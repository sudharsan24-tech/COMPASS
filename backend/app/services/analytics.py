"""Student and institutional analytics computed from stored records only."""

from __future__ import annotations

import datetime as dt
from collections import Counter, defaultdict
from typing import Dict, List, Optional

from sqlalchemy import func
from sqlalchemy.orm import Session

from ..algorithms.readiness import compute_readiness
from ..db.models import (
    AssessmentAttempt,
    CareerRole,
    CompetencyEvidence,
    Concept,
    InterviewSession,
    Notification,
    Opportunity,
    OpportunityApplication,
    ProjectSubmission,
    ResumeProfile,
    ResumeSuggestion,
    Skill,
    StudentProfile,
    StudentSkill,
    Subject,
    Unit,
    User,
)
from . import careers as career_service
from . import skills as skill_service

MIN_COHORT = 5


def student_dashboard(db: Session, student: StudentProfile) -> Dict[str, object]:
    states = skill_service.student_states(db, student.id)
    tracked = [state for state in states.values() if state.level > 0]
    verified = [state for state in tracked if state.status in ("verified", "demonstrated")]
    evidence_count = (
        db.query(func.count(CompetencyEvidence.id)).filter(CompetencyEvidence.student_id == student.id).scalar() or 0
    )
    attempts = (
        db.query(AssessmentAttempt)
        .filter(AssessmentAttempt.student_id == student.id, AssessmentAttempt.status != "in_progress")
        .order_by(AssessmentAttempt.id.desc())
        .limit(10)
        .all()
    )
    interviews = (
        db.query(InterviewSession)
        .filter(InterviewSession.student_id == student.id, InterviewSession.status == "completed")
        .order_by(InterviewSession.id.desc())
        .limit(5)
        .all()
    )
    projects = db.query(ProjectSubmission).filter(ProjectSubmission.student_id == student.id).all()
    resume = db.query(ResumeProfile).filter(ResumeProfile.student_id == student.id).first()
    pending_suggestions = (
        db.query(func.count(ResumeSuggestion.id))
        .filter(ResumeSuggestion.student_id == student.id, ResumeSuggestion.status == "pending")
        .scalar()
        or 0
    )

    role = db.get(CareerRole, student.target_role_id) if student.target_role_id else None
    readiness = career_service.readiness_for_role(db, student, role) if role else None
    gaps = career_service.gap_analysis(db, student, role)["gaps"][:5] if role else []

    upcoming = (
        db.query(Opportunity)
        .filter(
            Opportunity.is_active.is_(True),
            Opportunity.deadline.isnot(None),
            Opportunity.deadline >= dt.datetime.now(dt.timezone.utc),
        )
        .order_by(Opportunity.deadline.asc())
        .limit(5)
        .all()
    )
    applications = (
        db.query(OpportunityApplication).filter(OpportunityApplication.student_id == student.id).count()
    )

    # Evidence timeline by month for the progress chart.
    evidence = (
        db.query(CompetencyEvidence)
        .filter(CompetencyEvidence.student_id == student.id)
        .order_by(CompetencyEvidence.created_at.asc())
        .all()
    )
    timeline: Dict[str, int] = defaultdict(int)
    for item in evidence:
        created = item.created_at or dt.datetime.now(dt.timezone.utc)
        timeline[created.strftime("%Y-%m")] += 1
    months = sorted(timeline.keys())[-8:]

    notifications = (
        db.query(Notification)
        .filter(Notification.user_id == student.user_id)
        .order_by(Notification.id.desc())
        .limit(6)
        .all()
    )

    next_actions: List[Dict[str, object]] = []
    if readiness:
        for gap in gaps[:3]:
            next_actions.append(
                {
                    "kind": "skill_gap",
                    "title": f"Close the {gap['name']} gap",
                    "detail": f"Required level {gap['required_level']}, current level {gap['student_level']}.",
                    "link": "/careers/gaps",
                }
            )
    if pending_suggestions:
        next_actions.append(
            {
                "kind": "resume",
                "title": f"Review {pending_suggestions} resume suggestion(s)",
                "detail": "New evidence can improve your resume. Approve only accurate lines.",
                "link": "/resume",
            }
        )
    if not assessed_count(db, student):
        next_actions.append(
            {
                "kind": "assessment",
                "title": "Verify a skill with a short quiz",
                "detail": "Self reports alone do not raise a skill to assessed.",
                "link": "/assess",
            }
        )
    if not interviews:
        next_actions.append(
            {
                "kind": "interview",
                "title": "Run your first mock interview",
                "detail": "Role-based questions with rubric feedback.",
                "link": "/interview",
            }
        )

    return {
        "student": {
            "name": student.user.full_name,
            "semester": student.current_semester,
            "department": student.department.name if student.department else None,
            "target_role": role.title if role else None,
            "is_demo": student.is_demo,
        },
        "skills": {
            "tracked": len(tracked),
            "verified": len(verified),
            "evidence": int(evidence_count),
            "by_status": dict(Counter(state.status for state in states.values())),
        },
        "readiness": readiness,
        "priority_gaps": gaps,
        "progress": [{"month": month, "evidence": timeline[month]} for month in months],
        "assessments": [
            {
                "id": item.id,
                "score": item.score,
                "status": item.status,
                "submitted_at": item.submitted_at.isoformat() if item.submitted_at else None,
            }
            for item in attempts
        ],
        "interviews": [
            {"id": item.id, "mode": item.mode, "score": item.score, "completed_at": item.completed_at.isoformat() if item.completed_at else None}
            for item in interviews
        ],
        "projects": {"count": len(projects), "reviewed": sum(1 for item in projects if item.status == "reviewed")},
        "resume": {
            "exists": resume is not None,
            "ats_score": resume.ats_score if resume else None,
            "completeness": resume.completeness if resume else None,
            "pending_suggestions": int(pending_suggestions),
        },
        "applications": int(applications),
        "upcoming_deadlines": [
            {
                "id": item.id,
                "title": item.title,
                "company": item.company_name,
                "deadline": item.deadline.isoformat() if item.deadline else None,
            }
            for item in upcoming
        ],
        "notifications": [
            {"id": item.id, "title": item.title, "body": item.body, "kind": item.kind, "read": item.read_at is not None}
            for item in notifications
        ],
        "next_actions": next_actions,
        "note": "All metrics are computed from stored evidence. No demonstration value is hardcoded.",
    }


def assessed_count(db: Session, student: StudentProfile) -> int:
    return (
        db.query(func.count(AssessmentAttempt.id))
        .filter(AssessmentAttempt.student_id == student.id, AssessmentAttempt.status != "in_progress")
        .scalar()
        or 0
    )


def faculty_overview(db: Session, department_id: Optional[int]) -> Dict[str, object]:
    query = db.query(StudentProfile)
    if department_id:
        query = query.filter(StudentProfile.department_id == department_id)
    students = query.all()
    student_ids = [student.id for student in students]
    cohort = len(student_ids)

    if cohort < MIN_COHORT:
        return {
            "cohort_size": cohort,
            "suppressed": True,
            "message": f"Aggregates are hidden below {MIN_COHORT} students to protect privacy.",
            "department_id": department_id,
        }

    skills = {skill.slug: skill.name for skill in db.query(Skill).all()}
    rows = (
        db.query(StudentSkill, Skill)
        .join(Skill, Skill.id == StudentSkill.skill_id)
        .filter(StudentSkill.student_id.in_(student_ids))
        .all()
    )
    by_skill: Dict[str, Dict[str, object]] = {}
    for state, skill in rows:
        bucket = by_skill.setdefault(
            skill.slug, {"slug": skill.slug, "name": skill.name, "levels": [], "verified": 0, "tracked": 0}
        )
        bucket["levels"].append(state.level)  # type: ignore[union-attr]
        bucket["tracked"] += 1  # type: ignore[operator]
        if state.status in ("verified", "demonstrated"):
            bucket["verified"] += 1  # type: ignore[operator]

    skill_summary = []
    for slug, bucket in by_skill.items():
        levels = bucket["levels"]  # type: ignore[assignment]
        skill_summary.append(
            {
                "slug": slug,
                "name": bucket["name"],
                "practising_students": bucket["tracked"],
                "verified_students": bucket["verified"],
                "mean_level": round(sum(levels) / len(levels), 2) if levels else 0.0,
            }
        )
    skill_summary.sort(key=lambda item: item["mean_level"])

    role_readiness = []
    for role in db.query(CareerRole).filter(CareerRole.is_active.is_(True)).all():
        required = skill_service.role_requirements(db, role.id)
        scores = []
        for student in students:
            states = skill_service.student_states(db, student.id)
            result = compute_readiness(role.slug, role.title, required, states)
            scores.append(result.readiness)
        role_readiness.append(
            {
                "role": role.title,
                "mean_readiness": round(sum(scores) / len(scores), 1) if scores else 0.0,
                "students_above_60": sum(1 for score in scores if score >= 60),
            }
        )
    role_readiness.sort(key=lambda item: item["mean_readiness"], reverse=True)

    attempts = (
        db.query(AssessmentAttempt)
        .filter(AssessmentAttempt.student_id.in_(student_ids), AssessmentAttempt.status != "in_progress")
        .all()
    )
    assessment_stats = {
        "attempts": len(attempts),
        "mean_score": round(sum(item.score or 0 for item in attempts) / len(attempts), 1) if attempts else 0.0,
    }

    subjects = (
        db.query(Subject)
        .filter(Subject.department_id == department_id)
        .all()
        if department_id
        else db.query(Subject).all()
    )
    subject_stats = []
    for subject in subjects[:12]:
        concept_count = (
            db.query(func.count(Concept.id)).join(Unit, Unit.id == Concept.unit_id).filter(Unit.subject_id == subject.id).scalar()
            or 0
        )
        subject_stats.append(
            {
                "subject": subject.title,
                "semester": subject.semester,
                "concepts": int(concept_count),
                "verification": subject.verification_status,
            }
        )

    return {
        "cohort_size": cohort,
        "suppressed": False,
        "department_id": department_id,
        "skills": skill_summary[:15],
        "weakest_skills": skill_summary[:5],
        "role_readiness": role_readiness,
        "assessment_stats": assessment_stats,
        "subjects": subject_stats,
        "note": (
            "Aggregates use stored competency records only. AI output never contributes to a student's grade, "
            "and cohorts smaller than 5 are not shown."
        ),
    }
