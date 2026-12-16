"""Competency evidence and student skill aggregation.

This module is the single place where new evidence becomes a student skill.
Every caller (assessment, project review, GitHub evidence, faculty review,
certification) goes through `record_evidence`, so downstream modules always see
one consistent state.
"""

from __future__ import annotations

import datetime as dt
from typing import Dict, List, Optional

from sqlalchemy.orm import Session

from ..db.models import (
    CompetencyEvidence,
    Notification,
    ResumeSuggestion,
    Skill,
    StudentProfile,
    StudentMilestone,
    StudentSkill,
)
from .skills import ensure_student_skill

STATUS_RANK: Dict[str, int] = {
    "untracked": 0,
    "exposed": 1,
    "learning": 2,
    "self_reported": 3,
    "assessed": 4,
    "demonstrated": 5,
    "verified": 6,
}

RELIABILITY: Dict[str, float] = {
    "assessment": 0.7,
    "project": 0.85,
    "github": 0.8,
    "faculty": 0.95,
    "certification": 0.75,
    "self_report": 0.3,
}

SOURCE_STATUS: Dict[str, str] = {
    "assessment": "assessed",
    "project": "demonstrated",
    "github": "demonstrated",
    "faculty": "verified",
    "certification": "assessed",
    "self_report": "self_reported",
}


def recompute_skill(db: Session, student_id: int, skill_id: int) -> StudentSkill:
    """Rebuild the aggregate skill row from its evidence.

    Level: highest awarded level, weighted down when the strongest supporting
    evidence is older than 18 months.
    Status: highest status tier among evidence sources, but 'verified' requires
    at least one verified evidence row.
    Confidence: 1 - product(1 - c_i) for the best three pieces of evidence,
    which rewards independent corroboration without letting many weak sources
    reach certainty.
    """
    row = ensure_student_skill(db, student_id, skill_id)
    evidence: List[CompetencyEvidence] = (
        db.query(CompetencyEvidence)
        .filter(CompetencyEvidence.student_id == student_id, CompetencyEvidence.skill_id == skill_id)
        .order_by(CompetencyEvidence.created_at.desc())
        .all()
    )
    if not evidence:
        row.level = 0
        row.confidence = 0.0
        row.status = "untracked"
        row.evidence_count = 0
        return row

    now = dt.datetime.now(dt.timezone.utc)
    best_level = 0
    status = "untracked"
    strongest: List[float] = []
    last_at = None
    for item in evidence:
        created = item.created_at or now
        if created.tzinfo is None:
            created = created.replace(tzinfo=dt.timezone.utc)
        age_days = (now - created).total_seconds() / 86400.0
        decay = 1.0 if age_days <= 547 else 0.8
        level = int(round(item.level_awarded * decay))
        best_level = max(best_level, level)
        candidate = SOURCE_STATUS.get(item.source_type, "assessed")
        if candidate == "verified" and not item.is_verified:
            candidate = "demonstrated"
        if STATUS_RANK.get(candidate, 0) > STATUS_RANK.get(status, 0):
            status = candidate
        reliability = RELIABILITY.get(item.source_type, 0.5) * min(max(item.confidence, 0.0), 1.0)
        strongest.append(reliability)
        if last_at is None or created > last_at:
            last_at = created

    strongest.sort(reverse=True)
    combined = 1.0
    for value in strongest[:3]:
        combined *= 1.0 - value
    confidence = round(min(1.0 - combined, 0.99), 3)

    row.level = max(0, min(best_level, 4))
    row.status = status
    row.confidence = confidence
    row.evidence_count = len(evidence)
    row.last_evidence_at = last_at
    return row


def record_evidence(
    db: Session,
    student: StudentProfile,
    *,
    skill_slug: str,
    source_type: str,
    source_ref: str,
    level: int,
    confidence: float,
    rubric: Optional[dict] = None,
    note: Optional[str] = None,
    verified: bool = False,
    actor_id: Optional[int] = None,
    propose_resume_update: bool = True,
) -> Optional[CompetencyEvidence]:
    """Record one piece of evidence and propagate its effects.

    Effects: skill aggregation, resume suggestion (student must approve),
    milestone completion, notification. Readiness is recomputed on read so no
    stale score is stored here.
    """
    skill = db.query(Skill).filter(Skill.slug == skill_slug).first()
    if skill is None:
        return None

    evidence = CompetencyEvidence(
        student_id=student.id,
        skill_id=skill.id,
        source_type=source_type,
        source_ref=source_ref[:400],
        level_awarded=max(0, min(level, 4)),
        confidence=max(0.0, min(confidence, 1.0)),
        rubric=rubric,
        note=note,
        verified_by=actor_id,
        is_verified=verified,
    )
    db.add(evidence)
    db.flush()

    updated = recompute_skill(db, student.id, skill.id)

    if propose_resume_update and updated.level >= 2:
        _propose_resume_line(db, student, skill, evidence, source_type)

    # Complete matching milestones so the roadmap and the Studio both reflect it.
    milestones = (
        db.query(StudentMilestone)
        .filter(
            StudentMilestone.student_id == student.id,
            StudentMilestone.skill_id == skill.id,
            StudentMilestone.status != "completed",
        )
        .all()
    )
    for milestone in milestones:
        milestone.status = "completed"
        milestone.evidence_id = evidence.id

    db.add(
        Notification(
            user_id=student.user_id,
            kind="competency",
            title=f"New evidence: {skill.name}",
            body=f"Level {updated.level} is now recorded from a {source_type.replace('_', ' ')}. "
                 f"Status: {updated.status.replace('_', ' ')}.",
            link="/skills",
        )
    )
    db.flush()
    return evidence


def _propose_resume_line(
    db: Session,
    student: StudentProfile,
    skill: Skill,
    evidence: CompetencyEvidence,
    source_type: str,
) -> None:
    scope = f"_{skill.slug}"
    pending = (
        db.query(ResumeSuggestion)
        .filter(
            ResumeSuggestion.student_id == student.id,
            ResumeSuggestion.status == "pending",
            ResumeSuggestion.rationale.like(f"%{scope}%"),
        )
        .first()
    )
    source_label = {
        "assessment": "assessment",
        "project": "reviewed project",
        "github": "public repository",
        "faculty": "faculty review",
        "certification": "certification",
    }.get(source_type, source_type)
    proposed = f"{skill.name} — evidenced by {source_label}: {evidence.source_ref}"
    if pending:
        return
    db.add(
        ResumeSuggestion(
            student_id=student.id,
            evidence_id=evidence.id,
            section="skills",
            proposed_text=proposed,
            rationale=f"Generated from competency evidence for {skill.name} {scope}. "
                      "Approve only if the statement is accurate for you.",
            status="pending",
        )
    )


def self_report(db: Session, student: StudentProfile, skill_slug: str) -> Optional[StudentSkill]:
    """A self report is recorded as weak evidence. It never grants proficiency."""
    evidence = record_evidence(
        db,
        student,
        skill_slug=skill_slug,
        source_type="self_report",
        source_ref="Student self report",
        level=1,
        confidence=0.3,
        note="Self reported. Verify with a reviewed project or faculty review to raise this.",
        propose_resume_update=False,
    )
    if evidence is None:
        return None
    skill = db.query(Skill).filter(Skill.slug == skill_slug).first()
    return (
        db.query(StudentSkill)
        .filter(StudentSkill.student_id == student.id, StudentSkill.skill_id == skill.id)
        .first()
    )
