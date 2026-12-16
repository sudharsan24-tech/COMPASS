"""Opportunity synchronisation with logging, retries and safe deactivation."""

from __future__ import annotations

import asyncio
import datetime as dt
import logging
from typing import Dict, List, Optional

from sqlalchemy.orm import Session

from ...algorithms.dedupe import should_deactivate
from ...algorithms.matching import match_skills
from ...ai.embeddings import service as embeddings
from ...db.models import Company, Opportunity, OpportunitySource, OpportunitySyncRun
from .. import skills as skill_service
from . import greenhouse

logger = logging.getLogger("compass.sync")


def _utc_naive(value):
    """SQLite returns naive datetimes; normalise both sides before comparing so
    an unchanged posting is not reported as updated on every sync."""
    if not isinstance(value, dt.datetime):
        return value
    if value.tzinfo is not None:
        return value.astimezone(dt.timezone.utc).replace(tzinfo=None)
    return value


def ensure_sources(db: Session) -> List[OpportunitySource]:
    sources: List[OpportunitySource] = []
    for board in greenhouse.configured_boards():
        name = f"greenhouse:{board}"
        source = db.query(OpportunitySource).filter(OpportunitySource.name == name).first()
        if source is None:
            source = OpportunitySource(
                name=name, kind="greenhouse", config={"board": board}, is_enabled=True, health="unknown"
            )
            db.add(source)
            db.flush()
        sources.append(source)
    return sources


def _ensure_company(db: Session, name: str) -> Company:
    company = db.query(Company).filter(Company.name == name).first()
    if company is None:
        company = Company(name=name)
        db.add(company)
        db.flush()
    return company


def upsert_opportunity(db: Session, source: OpportunitySource, payload: Dict[str, object], index) -> str:
    """Insert or update one posting. Returns created|updated|unchanged."""
    existing = (
        db.query(Opportunity)
        .filter(Opportunity.source_id == source.id, Opportunity.external_id == payload["external_id"])
        .first()
    )
    now = dt.datetime.now(dt.timezone.utc)
    company = _ensure_company(db, str(payload["company_name"]))
    description = str(payload.get("description") or "")
    inferred = []
    if description and index is not None:
        hits = match_skills(description[:6000], index, top_semantic=0)
        inferred = [hit.slug for hit in hits if hit.confidence >= 0.75][:12]

    fields = {
        "title": payload["title"],
        "location": payload.get("location"),
        "is_remote": payload.get("is_remote", False),
        "description": description,
        "employment_type": payload.get("employment_type"),
        "apply_url": payload["apply_url"],
        "posted_at": _utc_naive(payload.get("posted_at")),
        "company_name": payload["company_name"],
        "company_id": company.id,
        "last_seen_at": now,
        "is_active": True,
    }
    if existing is None:
        opportunity = Opportunity(
            source_id=source.id,
            external_id=str(payload["external_id"]),
            kind=str(payload.get("kind", "job")),
            status="open",
            required_skills=inferred,
            **fields,
        )
        db.add(opportunity)
        db.flush()
        opportunity.embedding = embeddings.embed(
            f"{opportunity.title} at {opportunity.company_name}. {description[:1200]}"
        )
        opportunity.synced_at = now
        return "created"

    changed = False
    for key, value in fields.items():
        if key in ("last_seen_at",):
            continue
        if _utc_naive(getattr(existing, key)) != _utc_naive(value):
            setattr(existing, key, value)
            changed = True
    if not existing.required_skills and inferred:
        existing.required_skills = inferred
        changed = True
    existing.last_seen_at = now
    existing.synced_at = now
    if existing.embedding is None:
        existing.embedding = embeddings.embed(f"{existing.title} at {existing.company_name}. {description[:1200]}")
    return "updated" if changed else "unchanged"


async def sync_source(db: Session, source: OpportunitySource) -> Dict[str, object]:
    run = OpportunitySyncRun(source_id=source.id, status="running", started_at=dt.datetime.now(dt.timezone.utc))
    db.add(run)
    db.flush()
    source.last_attempt_at = run.started_at

    board = str(source.config.get("board") or source.name.split(":", 1)[-1])
    index = skill_service.index_for(db)
    fetched = created = updated = unchanged = 0
    errors: List[str] = []

    try:
        jobs = await greenhouse.fetch_board(board)
        fetched = len(jobs)
        seen_ids = set()
        for payload in jobs:
            seen_ids.add(str(payload["external_id"]))
            outcome = upsert_opportunity(db, source, payload, index)
            if outcome == "created":
                created += 1
            elif outcome == "updated":
                updated += 1
            else:
                unchanged += 1

        # Safe deactivation: only after a successful fetch for this board.
        now = dt.datetime.now(dt.timezone.utc)
        deactivated = 0
        stale = (
            db.query(Opportunity)
            .filter(
                Opportunity.source_id == source.id,
                Opportunity.is_active.is_(True),
                Opportunity.external_id.notin_(seen_ids) if seen_ids else True,
            )
            .all()
        )
        for item in stale:
            if should_deactivate(item.last_seen_at, now):
                item.is_active = False
                item.status = "closed"
                deactivated += 1

        source.last_success_at = now
        source.last_error = None
        source.health = "healthy"
        run.status = "success"
        run.deactivated = deactivated
        db.commit()
    except Exception as exc:
        db.rollback()
        # Reload the run and source after rollback; nothing is deactivated.
        run = db.get(OpportunitySyncRun, run.id) or OpportunitySyncRun(source_id=source.id)
        source = db.get(OpportunitySource, source.id)
        message = f"{type(exc).__name__}: {exc}"
        logger.warning("Sync failed for %s: %s", source.name, message)
        run.status = "failed"
        run.message = message
        source.last_error = message
        source.health = "failing" if source.health != "healthy" else "degraded"
        errors.append(message)
        db.commit()

    run.finished_at = dt.datetime.now(dt.timezone.utc)
    run.fetched = fetched
    run.created = created
    run.updated = updated
    if errors and run.status == "success":
        run.status = "partial"
        run.message = "; ".join(errors)
    db.commit()
    return {
        "source": source.name,
        "status": run.status,
        "fetched": fetched,
        "created": created,
        "updated": updated,
        "unchanged": unchanged,
        "deactivated": run.deactivated or 0,
        "message": run.message,
    }


async def sync_all(db: Session, source_name: Optional[str] = None) -> List[Dict[str, object]]:
    sources = ensure_sources(db)
    if source_name:
        sources = [source for source in sources if source.name == source_name]
    results = []
    for source in sources:
        results.append(await sync_source(db, source))
        await asyncio.sleep(0.2)
    return results
