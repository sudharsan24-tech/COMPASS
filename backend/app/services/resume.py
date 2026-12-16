"""Evidence-supported resume: assembly, suggestions, versions and exports."""

from __future__ import annotations

import datetime as dt
from typing import Dict, List, Optional

from sqlalchemy.orm import Session

from ..algorithms.resume_quality import evaluate, unsupported_claims
from ..db.models import (
    CareerRole,
    CompetencyEvidence,
    ProjectSubmission,
    ResumeProfile,
    ResumeSuggestion,
    ResumeVersion,
    Skill,
    StudentProfile,
    StudentSkill,
)


def _contact(student: StudentProfile) -> Dict[str, str]:
    return {
        "email": student.user.email,
        "location": student.location_preference or "",
        "github": student.github_url or "",
        "linkedin": student.linkedin_url or "",
    }


def build_base_content(db: Session, student: StudentProfile) -> Dict[str, object]:
    department = student.department
    institution = student.institution
    skills = (
        db.query(StudentSkill, Skill)
        .join(Skill, Skill.id == StudentSkill.skill_id)
        .filter(StudentSkill.student_id == student.id, StudentSkill.level > 0)
        .order_by(StudentSkill.level.desc(), Skill.name.asc())
        .all()
    )
    projects = (
        db.query(ProjectSubmission)
        .filter(ProjectSubmission.student_id == student.id, ProjectSubmission.status.in_(("submitted", "reviewed")))
        .order_by(ProjectSubmission.id.desc())
        .limit(6)
        .all()
    )
    achievements = (
        db.query(CompetencyEvidence)
        .filter(CompetencyEvidence.student_id == student.id, CompetencyEvidence.verified_by.isnot(None))
        .order_by(CompetencyEvidence.id.desc())
        .limit(6)
        .all()
    )
    role = db.get(CareerRole, student.target_role_id) if student.target_role_id else None

    return {
        "name": student.user.full_name,
        "headline": role.title if role else f"{department.name} student" if department else "Engineering student",
        "contact": _contact(student),
        "summary": (
            f"{department.name if department else 'Engineering'} student at "
            f"{institution.name if institution else 'university'} targeting a {role.title if role else 'technology'} role. "
            f"{len(skills)} skills with recorded evidence."
        ),
        "skills": [f"{skill.name} (level {row.level})" for row, skill in skills[:14]],
        "projects": [
            {
                "title": project.title,
                "tech": ", ".join(project.tech_tags or []),
                "description": project.description or "",
                "url": project.github_url or project.live_url or "",
            }
            for project in projects
        ],
        "education": [
            {
                "degree": department.degree if department else "B.E.",
                "institution": institution.name if institution else "",
                "years": f"{student.graduation_year - 4}-{student.graduation_year}" if student.graduation_year else "",
                "score": f"CGPA {student.cgpa}" if student.cgpa else "",
            }
        ],
        "achievements": [item.note for item in achievements if item.note],
    }


def get_or_create(db: Session, student: StudentProfile) -> ResumeProfile:
    profile = db.query(ResumeProfile).filter(ResumeProfile.student_id == student.id).first()
    if profile is None:
        profile = ResumeProfile(
            student_id=student.id,
            content=build_base_content(db, student),
            target_role_id=student.target_role_id,
        )
        db.add(profile)
        db.flush()
    return profile


def refresh_quality(db: Session, profile: ResumeProfile) -> Dict[str, object]:
    check = evaluate(profile.content or {})
    profile.ats_score = check.ats_score
    profile.completeness = check.completeness
    db.flush()
    return {
        "ats_score": check.ats_score,
        "completeness": check.completeness,
        "issues": check.issues,
        "checks": check.checks,
    }


def approve_suggestion(db: Session, profile: ResumeProfile, suggestion: ResumeSuggestion) -> Dict[str, object]:
    content = dict(profile.content or {})
    allowed = list(content.get("skills", [])) + [profile.headline or "", suggestion.proposed_text.split("—")[0]]
    if suggestion.evidence_id:
        evidence = db.get(CompetencyEvidence, suggestion.evidence_id)
        if evidence is not None:
            allowed.append(evidence.source_ref or "")
            skill = db.get(Skill, evidence.skill_id)
            if skill is not None:
                allowed.append(skill.name)
    flagged = unsupported_claims(suggestion.proposed_text, allowed)
    if flagged:
        raise ValueError(f"The suggestion contains unsupported names: {', '.join(flagged[:4])}")
    skills = list(content.get("skills") or [])
    if suggestion.proposed_text not in skills:
        skills.append(suggestion.proposed_text)
    content["skills"] = skills
    profile.content = content
    suggestion.status = "approved"
    suggestion.decided_at = dt.datetime.now(dt.timezone.utc)

    version_number = (
        db.query(ResumeVersion).filter(ResumeVersion.student_id == profile.student_id).count() + 1
    )
    db.add(
        ResumeVersion(
            student_id=profile.student_id,
            version=version_number,
            content=content,
            note=f"Approved suggestion: {suggestion.proposed_text[:120]}",
        )
    )
    quality = refresh_quality(db, profile)
    db.commit()
    return {"status": "approved", "quality": quality, "version": version_number}


def save_version(db: Session, profile: ResumeProfile, note: str, user_id: Optional[int] = None) -> ResumeVersion:
    version_number = db.query(ResumeVersion).filter(ResumeVersion.student_id == profile.student_id).count() + 1
    version = ResumeVersion(
        student_id=profile.student_id, version=version_number, content=profile.content, note=note, created_by=user_id
    )
    db.add(version)
    db.commit()
    return version


def import_resume_text(db: Session, profile: ResumeProfile, text: str) -> Dict[str, object]:
    """Read a plain text resume into a draft. Nothing is applied to the resume
    until the student reviews the extracted fields."""
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    extracted = {
        "detected_skills": [],
        "detected_email": None,
        "line_count": len(lines),
        "preview": lines[:8],
    }
    from ..algorithms.matching import match_skills
    from .skills import index_for

    hits = match_skills(text[:8000], index_for(db), top_semantic=0)
    extracted["detected_skills"] = [
        {"slug": hit.slug, "name": hit.name, "confidence": hit.confidence, "method": hit.method}
        for hit in hits[:12]
    ]
    extracted["note"] = (
        "Detected skills are not added to your profile automatically. Confirm each one, then verify it with an "
        "assessment or project review."
    )
    return extracted
