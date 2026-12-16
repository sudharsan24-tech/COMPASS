"""Opportunity eligibility and ranking using stored, evidenced data."""

from __future__ import annotations

import datetime as dt
from typing import Dict, List, Optional

from sqlalchemy.orm import Session

from ...algorithms.eligibility import StudentFacts, evaluate
from ...algorithms.ranking import OpportunityFacts, rank
from ...ai.embeddings import cosine, service as embeddings
from ...db.models import (
    CareerRole,
    Opportunity,
    OpportunityApplication,
    OpportunityBookmark,
    Skill,
    StudentProfile,
)
from .. import skills as skill_service


def student_facts(db: Session, student: StudentProfile) -> StudentFacts:
    department = student.department
    states = skill_service.student_states(db, student.id)
    levels = {slug: state.level / 4.0 for slug, state in states.items()}
    return StudentFacts(
        department_code=department.code if department else None,
        cgpa=student.cgpa,
        backlogs=student.backlog_count,
        graduation_year=student.graduation_year,
        skills=levels,
    )


def _role_similarity(title: str, target: Optional[CareerRole]) -> float:
    if target is None:
        return 0.3
    title_norm = title.lower()
    target_words = [word for word in target.title.lower().split() if len(word) > 3]
    if not target_words:
        return 0.3
    hits = sum(1 for word in target_words if word in title_norm)
    return min(0.4 + 0.6 * (hits / len(target_words)), 1.0)


def recommend(
    db: Session,
    student: StudentProfile,
    *,
    limit: int = 20,
    include_ineligible: bool = False,
) -> Dict[str, object]:
    facts = student_facts(db, student)
    states = skill_service.student_states(db, student.id)
    target = db.get(CareerRole, student.target_role_id) if student.target_role_id else None

    role_embedding = target.embedding if target else None
    student_blob = " ".join(
        f"{skill.slug} level {states[skill.slug].level}"
        for skill in db.query(Skill).all()
        if skill.slug in states and states[skill.slug].level > 0
    )
    student_embedding = embeddings.embed(student_blob) if student_blob else None

    bookmarked = {
        row.opportunity_id
        for row in db.query(OpportunityBookmark).filter(OpportunityBookmark.student_id == student.id).all()
    }
    applied = {
        row.opportunity_id: row.status
        for row in db.query(OpportunityApplication).filter(OpportunityApplication.student_id == student.id).all()
    }

    opportunities = (
        db.query(Opportunity)
        .filter(Opportunity.is_active.is_(True), Opportunity.status.in_(("open", "published")))
        .order_by(Opportunity.last_seen_at.desc())
        .limit(400)
        .all()
    )

    facts_list: List[OpportunityFacts] = []
    context: Dict[int, Dict[str, object]] = {}

    for item in opportunities:
        required = list(item.required_skills or [])
        # Inferred skills never make a student ineligible for an external job.
        eligibility = evaluate(
            facts,
            eligible_departments=item.eligible_departments,
            min_cgpa=item.min_cgpa,
            max_backlogs=item.max_backlogs,
            graduation_year=item.graduation_year,
            deadline=item.deadline,
            required_skills=[],
        )
        if item.kind == "campus":
            coverage_needed = required + list(item.preferred_skills or [])
            missing = [slug for slug in coverage_needed if facts.skills.get(slug, 0.0) < 0.5]
            status = eligibility.status
            if status == "eligible" and missing:
                status = "potential"
        else:
            missing = [slug for slug in required if facts.skills.get(slug, 0.0) < 0.5][:6]
            status = "unknown" if eligibility.status == "eligible" else eligibility.status

        checked = [facts.skills.get(slug, 0.0) for slug in required]
        coverage = sum(checked) / len(checked) if checked else 0.0
        semantic = 0.0
        if student_embedding and item.embedding:
            semantic = (cosine(student_embedding, item.embedding) + 1) / 2 * 0.5
        elif role_embedding and item.embedding:
            semantic = cosine(role_embedding, item.embedding)

        facts_list.append(
            OpportunityFacts(
                id=item.id,
                title=item.title,
                company=item.company_name,
                eligibility=status,
                missing_skills=missing,
                required_coverage=coverage,
                role_relevance=_role_similarity(item.title, target),
                semantic=max(0.0, semantic),
                posted_at=item.posted_at,
                deadline=item.deadline,
            )
        )
        context[item.id] = {
            "id": item.id,
            "kind": item.kind,
            "title": item.title,
            "company": item.company_name,
            "location": item.location,
            "apply_url": item.apply_url,
            "deadline": item.deadline.isoformat() if item.deadline else None,
            "posted_at": item.posted_at.isoformat() if item.posted_at else None,
            "ctc": item.ctc,
            "vacancies": item.vacancies,
            "is_remote": item.is_remote,
            "employment_type": item.employment_type,
            "bookmarked": item.id in bookmarked,
            "application_status": applied.get(item.id),
            "reasons": eligibility.reasons,
            "failed": eligibility.failed,
        }

    ranked = rank(facts_list)
    rows = []
    for row in ranked:
        if not include_ineligible and row["eligibility"] == "not_eligible":
            continue
        merged = dict(row)
        merged.update(context[row["opportunity_id"]])
        merged["missing_skills"] = row["missing_skills"]
        rows.append(merged)
        if len(rows) >= limit:
            break

    return {
        "generated_at": dt.datetime.now(dt.timezone.utc).isoformat(),
        "target_role": target.title if target else None,
        "note": (
            "Eligibility is decided by rules, not by the AI model. External postings rarely publish "
            "eligibility, so they show as unknown rather than eligible."
        ),
        "opportunities": rows,
    }
