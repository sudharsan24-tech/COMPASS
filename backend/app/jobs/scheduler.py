"""Background opportunity synchronisation.

One interval job runs while the backend process is alive. A lock file prevents
two processes (for example uvicorn reload workers) from running duplicate
synchronisations on the same machine.
"""

from __future__ import annotations

import asyncio
import datetime as dt
import logging
import os
from pathlib import Path
from typing import Optional

from apscheduler.schedulers.asyncio import AsyncIOScheduler

from ..core.config import settings
from ..db.base import SessionLocal
from ..services.opportunities import sync as sync_service

logger = logging.getLogger("compass.scheduler")

_scheduler: Optional[AsyncIOScheduler] = None
LOCK_FILE = settings.data_dir / "scheduler.lock"


def _lock_is_stale() -> bool:
    if not LOCK_FILE.exists():
        return True
    try:
        pid = int(LOCK_FILE.read_text().strip())
    except (ValueError, OSError):
        return True
    if pid == os.getpid():
        return False
    try:
        os.kill(pid, 0)
        return False  # another live process holds the lock
    except OSError:
        return True


def _claim_lock() -> bool:
    if not _lock_is_stale():
        logger.warning("Scheduler lock held by another process; not starting a second scheduler")
        return False
    LOCK_FILE.parent.mkdir(parents=True, exist_ok=True)
    LOCK_FILE.write_text(str(os.getpid()))
    return True


def release_lock() -> None:
    try:
        if LOCK_FILE.exists() and LOCK_FILE.read_text().strip() == str(os.getpid()):
            LOCK_FILE.unlink()
    except OSError:
        pass


async def sync_job() -> None:
    db = SessionLocal()
    try:
        results = await sync_service.sync_all(db)
        logger.info("Opportunity sync finished: %s", results)
    except Exception as exc:  # never let the scheduler die
        logger.error("Opportunity sync job failed: %s", exc)
    finally:
        db.close()


async def deadline_reminders() -> None:
    """Notify students about deadlines in the next 72 hours. Idempotent per day."""
    from ..db.models import Notification, Opportunity, OpportunityApplication, StudentProfile, User
    from ..services.notifications import notify

    db = SessionLocal()
    try:
        now = dt.datetime.now(dt.timezone.utc)
        until = now + dt.timedelta(hours=72)
        upcoming = (
            db.query(Opportunity)
            .filter(Opportunity.is_active.is_(True), Opportunity.deadline.between(now, until))
            .all()
        )
        created = 0
        for opportunity in upcoming:
            applications = (
                db.query(OpportunityApplication, StudentProfile, User)
                .join(StudentProfile, StudentProfile.id == OpportunityApplication.student_id)
                .join(User, User.id == StudentProfile.user_id)
                .filter(OpportunityApplication.opportunity_id == opportunity.id)
                .all()
            )
            for application, student, user in applications:
                if application.status in ("applied", "withdrawn", "rejected"):
                    continue
                duplicate = (
                    db.query(Notification)
                    .filter(
                        Notification.user_id == user.id,
                        Notification.kind == "deadline",
                        Notification.link == f"/opportunities/{opportunity.id}",
                        Notification.created_at >= now - dt.timedelta(hours=24),
                    )
                    .first()
                )
                if duplicate:
                    continue
                notify(
                    db,
                    user.id,
                    title=f"Deadline soon: {opportunity.company_name}",
                    body=f"{opportunity.title} closes on {opportunity.deadline.date()}.",
                    kind="deadline",
                    link=f"/opportunities/{opportunity.id}",
                )
                created += 1
        db.commit()
        if created:
            logger.info("Created %s deadline reminders", created)
    except Exception as exc:
        logger.warning("Deadline reminder job failed: %s", exc)
    finally:
        db.close()


def start_scheduler() -> Optional[AsyncIOScheduler]:
    global _scheduler
    if not settings.opportunity_sync_enabled:
        logger.info("Opportunity sync disabled by configuration")
        return None
    if not settings.run_scheduler_in_api:
        logger.info("Scheduler disabled in the API process; run it separately")
        return None
    if _scheduler is not None:
        return _scheduler
    if not _claim_lock():
        return None
    scheduler = AsyncIOScheduler(timezone="UTC")
    scheduler.add_job(
        sync_job,
        "interval",
        minutes=settings.opportunity_sync_interval_minutes,
        id="opportunity_sync",
        max_instances=1,
        coalesce=True,
        next_run_time=dt.datetime.now(dt.timezone.utc) + dt.timedelta(seconds=20)
        if settings.opportunity_sync_on_startup
        else None,
    )
    scheduler.add_job(deadline_reminders, "interval", hours=6, id="deadline_reminders", max_instances=1)
    scheduler.start()
    _scheduler = scheduler
    logger.info("Scheduler started: sync every %s minutes", settings.opportunity_sync_interval_minutes)
    return scheduler


def stop_scheduler() -> None:
    global _scheduler
    if _scheduler is not None:
        _scheduler.shutdown(wait=False)
        _scheduler = None
    release_lock()
