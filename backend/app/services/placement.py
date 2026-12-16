"""Campus placement drives managed by placement officers."""

from __future__ import annotations

import datetime as dt
from typing import Dict, List, Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..algorithms.eligibility import StudentFacts, evaluate
from ..db.models import (
    Company,
    Institution,
    Opportunity,
    OpportunityApplication,
    OpportunitySource,
    PlacementProfile,
    StudentProfile,
)
from .notifications import notify

CAMPUS_SOURCE = "campus-placements"


def campus_source(db: Session) -> OpportunitySource:
    source = db.query(OpportunitySource).filter(OpportunitySource.name == CAMPUS_SOURCE).first()
    if source is None:
        source = OpportunitySource(
            name=CAMPUS_SOURCE, kind="campus", config={}, is_enabled=True, health="healthy",
            last_success_at=dt.datetime.now(dt.timezone.utc),
        )
        db.add(source)
        db.flush()
    return source


def create_drive(db: Session, officer: PlacementProfile, payload: dict, user_id: int) -> Opportunity:
    source = campus_source(db)
    company = db.query(Company).filter(Company.name == payload["company_name"]).first()
    if company is None:
        company = Company(name=payload["company_name"], description=payload.get("company_description"))
        db.add(company)
        db.flush()
    status = payload.get("status", "draft")
    if status not in ("draft", "published", "closed", "archived"):
        raise HTTPException(422, "Invalid status")
    drive = Opportunity(
        source_id=source.id,
        external_id=f"campus-{payload['company_name'].lower().replace(' ', '-')}-{int(dt.datetime.now().timestamp())}",
        kind="campus",
        company_id=company.id,
        company_name=payload["company_name"],
        title=payload["role_title"],
        location=payload.get("location"),
        description=payload.get("description"),
        apply_url=payload.get("registration_url") or "",
        registration_url=payload.get("registration_url"),
        ctc=payload.get("ctc"),
        vacancies=payload.get("vacancies"),
        eligible_departments=payload.get("eligible_departments") or [],
        min_cgpa=payload.get("min_cgpa"),
        max_backlogs=payload.get("max_backlogs"),
        graduation_year=payload.get("graduation_year"),
        deadline=payload.get("deadline"),
        drive_date=payload.get("drive_date"),
        rounds=payload.get("rounds") or [],
        required_skills=payload.get("required_skills") or [],
        preferred_skills=payload.get("preferred_skills") or [],
        notes=payload.get("notes"),
        institution_id=officer.institution_id,
        created_by=user_id,
        status=status,
        is_active=status in ("published", "draft"),
        synced_at=dt.datetime.now(dt.timezone.utc),
        last_seen_at=dt.datetime.now(dt.timezone.utc),
    )
    db.add(drive)
    db.commit()
    db.refresh(drive)
    return drive


def update_drive(db: Session, drive: Opportunity, payload: dict) -> Opportunity:
    for field in (
        "title", "location", "description", "ctc", "vacancies", "eligible_departments", "min_cgpa",
        "max_backlogs", "graduation_year", "deadline", "drive_date", "registration_url", "apply_url",
        "rounds", "required_skills", "preferred_skills", "notes", "status",
    ):
        if field in payload and payload[field] is not None:
            setattr(drive, field, payload[field])
    if "status" in payload:
        drive.is_active = payload["status"] in ("draft", "published")
    db.commit()
    db.refresh(drive)
    return drive


def eligible_students(db: Session, drive: Opportunity, limit: int = 200) -> List[Dict[str, object]]:
    from . import skills as skill_service

    students = db.query(StudentProfile).all()
    results = []
    for student in students:
        states = skill_service.student_states(db, student.id)
        facts = StudentFacts(
            department_code=student.department.code if student.department else None,
            cgpa=student.cgpa,
            backlogs=student.backlog_count,
            graduation_year=student.graduation_year,
            skills={slug: state.level / 4.0 for slug, state in states.items()},
        )
        outcome = evaluate(
            facts,
            eligible_departments=drive.eligible_departments,
            min_cgpa=drive.min_cgpa,
            max_backlogs=drive.max_backlogs,
            graduation_year=drive.graduation_year,
            deadline=drive.deadline,
        )
        if outcome.status == "not_eligible":
            continue
        results.append(
            {
                "student_id": student.id,
                "name": student.user.full_name,
                "department": student.department.code if student.department else None,
                "cgpa": student.cgpa,
                "eligibility": outcome.status,
                "missing_skills": outcome.missing_skills,
                "sgpa_note": outcome.reasons,
            }
        )
    results.sort(key=lambda item: (-(item["cgpa"] or 0), item["name"]))
    return results[:limit]


def publish_notifications(db: Session, drive: Opportunity) -> int:
    students = eligible_students(db, drive)
    count = 0
    for item in students:
        student = db.get(StudentProfile, item["student_id"])
        if student is None:
            continue
        notify(
            db,
            student.user_id,
            title=f"New campus drive: {drive.company_name}",
            body=f"{drive.title}. Deadline {drive.deadline.date() if drive.deadline else 'not published'}.",
            kind="placement",
            link=f"/opportunities?drive={drive.id}",
        )
        count += 1
    db.commit()
    return count


def drives(db: Session, institution_id: Optional[int] = None, published_only: bool = False) -> List[Opportunity]:
    query = db.query(Opportunity).filter(Opportunity.kind == "campus")
    if institution_id:
        query = query.filter(Opportunity.institution_id == institution_id)
    if published_only:
        query = query.filter(Opportunity.status == "published", Opportunity.is_active.is_(True))
    return query.order_by(Opportunity.id.desc()).all()


def serialize_drive(drive: Opportunity) -> Dict[str, object]:
    return {
        "id": drive.id,
        "company_name": drive.company_name,
        "role_title": drive.title,
        "location": drive.location,
        "ctc": drive.ctc,
        "vacancies": drive.vacancies,
        "eligible_departments": drive.eligible_departments,
        "min_cgpa": drive.min_cgpa,
        "max_backlogs": drive.max_backlogs,
        "graduation_year": drive.graduation_year,
        "deadline": drive.deadline.isoformat() if drive.deadline else None,
        "drive_date": drive.drive_date.isoformat() if drive.drive_date else None,
        "registration_url": drive.registration_url,
        "rounds": drive.rounds,
        "status": drive.status,
        "required_skills": drive.required_skills,
        "preferred_skills": drive.preferred_skills,
        "notes": drive.notes,
        "applications": None,
    }
