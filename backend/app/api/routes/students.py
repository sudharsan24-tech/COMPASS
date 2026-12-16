"""Student profile, dashboard and Studio state."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ...core.deps import current_student, get_current_user
from ...db.base import get_db
from ...db.models import CareerRole, Concept, Department, StudentMilestone, StudioState, User
from ...schemas import ProfileUpdate, StudioStateUpdate
from ...services.analytics import student_dashboard
from ...services.notifications import list_for

router = APIRouter(prefix="/students", tags=["students"])

QUALITY_ALIASES = {"balanced": "high", "low": "performance"}
QUALITY_VALUES = {"performance", "high", "ultra"}


def normalize_quality(value: str | None, default: str = "high") -> str:
    if not value:
        return default
    mapped = QUALITY_ALIASES.get(value, value)
    return mapped if mapped in QUALITY_VALUES else default


@router.get("/me/profile")
def my_profile(student=Depends(current_student), db: Session = Depends(get_db)):
    department = student.department
    role = db.get(CareerRole, student.target_role_id) if student.target_role_id else None
    return {
        "id": student.id,
        "name": student.user.full_name,
        "email": student.user.email,
        "institution": student.institution.name if student.institution else None,
        "institution_id": student.institution_id,
        "department": department.name if department else None,
        "department_code": department.code if department else None,
        "department_id": student.department_id,
        "regulation_id": student.regulation_id,
        "semester": student.current_semester,
        "graduation_year": student.graduation_year,
        "cgpa": student.cgpa,
        "backlogs": student.backlog_count,
        "target_role": {"id": role.id, "title": role.title, "slug": role.slug} if role else None,
        "github_url": student.github_url,
        "linkedin_url": student.linkedin_url,
        "location_preference": student.location_preference,
        "interests": student.interests or [],
        "preferred_difficulty": student.preferred_difficulty,
        "onboarding_complete": student.onboarding_complete,
        "is_demo": student.is_demo,
    }


@router.patch("/me/profile")
def update_profile(payload: ProfileUpdate, student=Depends(current_student), db: Session = Depends(get_db)):
    data = payload.model_dump(exclude_unset=True)
    if "department_id" in data and data["department_id"]:
        if db.get(Department, data["department_id"]) is None:
            raise HTTPException(422, "Unknown department")
    if "target_role_id" in data and data["target_role_id"]:
        if db.get(CareerRole, data["target_role_id"]) is None:
            raise HTTPException(422, "Unknown career role")
    for field, value in data.items():
        setattr(student, field, value)
    if data.get("target_role_id") or data.get("department_id"):
        student.onboarding_complete = bool(student.department_id and student.current_semester)
    db.commit()
    db.refresh(student)
    return {"status": "updated", "onboarding_complete": student.onboarding_complete}


@router.get("/me/dashboard")
def dashboard(student=Depends(current_student), db: Session = Depends(get_db)):
    return student_dashboard(db, student)


@router.get("/me/notifications")
def notifications(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return list_for(db, user)


@router.post("/me/notifications/{notification_id}/read")
def read_notification(notification_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    from ...services.notifications import mark_read

    if not mark_read(db, user, notification_id):
        raise HTTPException(404, "Notification not found")
    return {"status": "read"}


@router.get("/me/milestones")
def milestones(student=Depends(current_student), db: Session = Depends(get_db)):
    rows = (
        db.query(StudentMilestone)
        .filter(StudentMilestone.student_id == student.id)
        .order_by(StudentMilestone.priority.desc())
        .limit(50)
        .all()
    )
    return [
        {
            "id": row.id,
            "title": row.title,
            "kind": row.kind,
            "status": row.status,
            "priority": row.priority,
            "skill_id": row.skill_id,
            "target_date": row.target_date.isoformat() if row.target_date else None,
        }
        for row in rows
    ]


@router.get("/me/studio")
def studio_state(student=Depends(current_student), db: Session = Depends(get_db)):
    state = db.query(StudioState).filter(StudioState.student_id == student.id).first()
    if state is None:
        state = StudioState(student_id=student.id, quality="high", state={})
        db.add(state)
        db.commit()
        db.refresh(state)

    from ...db.models import CareerRole as Role
    from ...db.models import CompetencyEvidence, ProjectSubmission, StudentSkill, Skill

    role = db.get(Role, student.target_role_id) if student.target_role_id else None
    verified = (
        db.query(StudentSkill, Skill)
        .join(Skill, Skill.id == StudentSkill.skill_id)
        .filter(
            StudentSkill.student_id == student.id,
            StudentSkill.status.in_(("verified", "demonstrated", "assessed")),
        )
        .order_by(StudentSkill.level.desc())
        .all()
    )
    projects = (
        db.query(ProjectSubmission)
        .filter(ProjectSubmission.student_id == student.id)
        .order_by(ProjectSubmission.id.desc())
        .limit(6)
        .all()
    )
    evidence_count = db.query(CompetencyEvidence).filter(CompetencyEvidence.student_id == student.id).count()

    return {
        "quality": normalize_quality(state.quality),
        "last_object": state.last_object,
        "visited_count": state.visited_count,
        "student": {"name": student.user.full_name, "semester": student.current_semester},
        "target_role": role.title if role else None,
        "achievements": [
            {"skill": skill.name, "level": row.level, "status": row.status} for row, skill in verified[:8]
        ],
        "evidence_count": evidence_count,
        "projects": [{"title": project.title, "status": project.status} for project in projects],
        "note": "Studio objects read live application data. Nothing here is decorative or invented.",
    }


@router.patch("/me/studio")
def update_studio(payload: StudioStateUpdate, student=Depends(current_student), db: Session = Depends(get_db)):
    state = db.query(StudioState).filter(StudioState.student_id == student.id).first()
    if state is None:
        state = StudioState(student_id=student.id, state={})
        db.add(state)
        db.flush()
    if payload.quality:
        state.quality = normalize_quality(payload.quality, state.quality or "high")
    if payload.last_object:
        state.last_object = payload.last_object
    if payload.visited:
        state.visited_count = (state.visited_count or 0) + 1
    db.commit()
    return {"status": "saved", "quality": state.quality, "visited_count": state.visited_count}


@router.get("/me/concepts")
def my_concepts(student=Depends(current_student), db: Session = Depends(get_db)):
    """Concepts the student can study now: current semester first, same
    department only, then other semesters of the same department."""
    from ...db.models import Subject, Unit

    query = db.query(Concept).join(Unit, Unit.id == Concept.unit_id).join(Subject, Subject.id == Unit.subject_id)
    if student.department_id:
        query = query.filter(Subject.department_id == student.department_id)
    rows = query.order_by(
        Subject.semester != (student.current_semester or 1), Subject.semester, Unit.number, Concept.id
    ).limit(80).all()
    return [
        {
            "id": concept.id,
            "name": concept.name,
            "unit": concept.unit.title,
            "subject": concept.unit.subject.title,
            "semester": concept.unit.subject.semester,
            "industry_note": concept.industry_note,
        }
        for concept in rows
    ]
