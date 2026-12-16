"""Faculty, placement officer and system routes."""

from __future__ import annotations

import datetime as dt
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.orm import Session

from ...core.deps import current_faculty, current_placement, get_current_user
from ...db.base import get_db
from ...db.models import (
    AuditLog,
    Department,
    Opportunity,
    OpportunityApplication,
    ProjectSubmission,
    Skill,
    StudentProfile,
    Subject,
    User,
)
from ...schemas import CampusDriveCreate, CampusDriveUpdate, CurriculumImportRequest
from ...services import analytics as analytics_service
from ...services import curriculum as curriculum_service
from ...services import documents
from ...services import placement as placement_service
from ...services.competency import record_evidence

router = APIRouter(tags=["institution"])


# ---------------------------------------------------------------------------
# Faculty
# ---------------------------------------------------------------------------
@router.get("/faculty/overview")
def faculty_overview(
    department_id: Optional[int] = None,
    faculty=Depends(current_faculty),
    db: Session = Depends(get_db),
):
    target = department_id or faculty.department_id
    data = analytics_service.faculty_overview(db, target)
    data["department"] = faculty.department.name if faculty.department else None
    data["requested_department_id"] = target
    return data


@router.get("/faculty/subjects")
def faculty_subjects(faculty=Depends(current_faculty), db: Session = Depends(get_db)):
    query = db.query(Subject)
    if faculty.department_id:
        query = query.filter(Subject.department_id == faculty.department_id)
    rows = query.order_by(Subject.semester, Subject.title).all()
    return [
        {
            "id": row.id,
            "code": row.code,
            "title": row.title,
            "semester": row.semester,
            "verification_status": row.verification_status,
            "concept_count": sum(len(unit.concepts) for unit in row.units),
            "source_ref": row.source_ref,
        }
        for row in rows
    ]


@router.post("/faculty/curriculum/import")
def import_curriculum(
    payload: CurriculumImportRequest, faculty=Depends(current_faculty), db: Session = Depends(get_db)
):
    subject_payload = dict(payload.subject)
    department = db.get(Department, faculty.department_id) if faculty.department_id else None
    if department is None:
        raise HTTPException(422, "Your faculty profile has no department")
    subject_payload["department_code"] = department.code
    subject_payload.setdefault("regulation", "manual")
    subject_payload.setdefault("verification_status", "faculty_reviewed")
    subject = curriculum_service.import_structured(
        db, subject_payload, source_note=f"Imported by faculty {faculty.user.full_name}"
    )
    result = curriculum_service.embed_subject(db, subject)
    db.add(AuditLog(user_id=faculty.user_id, action="curriculum_import", resource=f"subject:{subject.id}"))
    db.commit()
    return {"subject_id": subject.id, "title": subject.title, **result}


@router.post("/faculty/curriculum/upload")
async def upload_curriculum(
    file: UploadFile = File(...),
    title: str = Form(...),
    source_note: str = Form(default=""),
    faculty=Depends(current_faculty),
    db: Session = Depends(get_db),
):
    data = await file.read()
    try:
        extracted = documents.extract(data, file.filename or "curriculum.pdf")
    except documents.DocumentError as exc:
        raise HTTPException(422, str(exc)) from exc
    if extracted.method == "ocr_required":
        document = curriculum_service.store_document(
            db,
            title=title,
            text=extracted.text,
            pages=extracted.pages,
            method="ocr_required",
            department_id=faculty.department_id,
            regulation_id=None,
            imported_by=faculty.user_id,
            file_name=file.filename,
            source_note=source_note or "Scanned document. OCR and faculty review required.",
        )
        return {
            "document_id": document.id,
            "status": "needs_review",
            "warnings": extracted.warnings,
            "units": [],
            "note": "No curriculum records were created. This document needs OCR and a faculty review.",
        }
    preview = curriculum_service.parse_pdf_curriculum(extracted.text)
    document = curriculum_service.store_document(
        db,
        title=title,
        text=extracted.text,
        pages=extracted.pages,
        method="text",
        department_id=faculty.department_id,
        regulation_id=None,
        imported_by=faculty.user_id,
        file_name=file.filename,
        source_note=source_note,
    )
    return {
        "document_id": document.id,
        "status": "parsed_for_review",
        "pages": extracted.pages,
        "units_detected": len(preview),
        "units": preview[:12],
        "warnings": extracted.warnings
        + [
            "Detected units and concepts are drafts. Confirm each name before importing them as a subject. "
            "Nothing from this parse was written to the curriculum tables."
        ],
    }


@router.get("/faculty/documents")
def faculty_documents(faculty=Depends(current_faculty), db: Session = Depends(get_db)):
    from ...db.models import CurriculumDocument

    query = db.query(CurriculumDocument)
    if faculty.department_id:
        query = query.filter(CurriculumDocument.department_id == faculty.department_id)
    rows = query.order_by(CurriculumDocument.id.desc()).limit(30).all()
    return [
        {
            "id": row.id,
            "title": row.title,
            "pages": row.page_count,
            "method": row.extraction_method,
            "status": row.status,
            "imported_at": row.created_at.isoformat() if row.created_at else None,
        }
        for row in rows
    ]


@router.post("/faculty/subjects/{subject_id}/verify")
def verify_subject(subject_id: int, faculty=Depends(current_faculty), db: Session = Depends(get_db)):
    subject = db.get(Subject, subject_id)
    if subject is None:
        raise HTTPException(404, "Subject not found")
    if faculty.department_id and subject.department_id != faculty.department_id:
        raise HTTPException(403, "This subject belongs to another department")
    subject.verification_status = "faculty_reviewed"
    subject.source_ref = (subject.source_ref or "") + f" | reviewed by {faculty.user.full_name}"
    db.add(AuditLog(user_id=faculty.user_id, action="curriculum_verify", resource=f"subject:{subject.id}"))
    db.commit()
    return {"status": "faculty_reviewed"}


@router.get("/faculty/projects/pending")
def pending_projects(faculty=Depends(current_faculty), db: Session = Depends(get_db)):
    query = (
        db.query(ProjectSubmission, StudentProfile)
        .join(StudentProfile, StudentProfile.id == ProjectSubmission.student_id)
        .filter(ProjectSubmission.status == "submitted")
    )
    if faculty.department_id:
        query = query.filter(StudentProfile.department_id == faculty.department_id)
    rows = query.order_by(ProjectSubmission.id.desc()).limit(40).all()
    return [
        {
            "id": project.id,
            "title": project.title,
            "student": student.user.full_name,
            "description": project.description,
            "github_url": project.github_url,
            "skill_slugs": project.skill_slugs,
            "submitted_at": project.created_at.isoformat() if project.created_at else None,
        }
        for project, student in rows
    ]


@router.post("/faculty/students/{student_id}/verify-skill")
def verify_skill(
    student_id: int,
    skill_slug: str,
    level: int = 3,
    note: str = "Faculty verification",
    faculty=Depends(current_faculty),
    db: Session = Depends(get_db),
):
    student = db.get(StudentProfile, student_id)
    if student is None:
        raise HTTPException(404, "Student not found")
    if faculty.department_id and student.department_id != faculty.department_id:
        raise HTTPException(403, "This student belongs to another department")
    if db.query(Skill).filter(Skill.slug == skill_slug).first() is None:
        raise HTTPException(404, "Skill not found")
    evidence = record_evidence(
        db,
        student,
        skill_slug=skill_slug,
        source_type="faculty",
        source_ref=note[:400],
        level=max(1, min(level, 4)),
        confidence=0.95,
        note=note,
        verified=True,
        actor_id=faculty.user_id,
    )
    db.add(AuditLog(user_id=faculty.user_id, action="verify_skill", resource=f"student:{student_id}:{skill_slug}"))
    db.commit()
    if evidence is None:
        raise HTTPException(400, "Could not record evidence")
    return {"status": "verified", "evidence_id": evidence.id}


# ---------------------------------------------------------------------------
# Placement officer
# ---------------------------------------------------------------------------
@router.get("/placement/drives")
def list_drives(officer=Depends(current_placement), db: Session = Depends(get_db)):
    rows = placement_service.drives(db, officer.institution_id)
    result = []
    for row in rows:
        data = placement_service.serialize_drive(row)
        data["applications"] = (
            db.query(OpportunityApplication).filter(OpportunityApplication.opportunity_id == row.id).count()
        )
        result.append(data)
    return result


@router.post("/placement/drives", status_code=201)
def create_drive(payload: CampusDriveCreate, officer=Depends(current_placement), db: Session = Depends(get_db)):
    drive = placement_service.create_drive(db, officer, payload.model_dump(), officer.user_id)
    return placement_service.serialize_drive(drive)


@router.patch("/placement/drives/{drive_id}")
def update_drive(
    drive_id: int, payload: CampusDriveUpdate, officer=Depends(current_placement), db: Session = Depends(get_db)
):
    drive = db.get(Opportunity, drive_id)
    if drive is None or drive.kind != "campus":
        raise HTTPException(404, "Campus drive not found")
    if drive.institution_id and drive.institution_id != officer.institution_id:
        raise HTTPException(403, "This drive belongs to another institution")
    updated = placement_service.update_drive(db, drive, payload.model_dump(exclude_unset=True))
    return placement_service.serialize_drive(updated)


@router.get("/placement/drives/{drive_id}/eligible")
def drive_eligible(drive_id: int, officer=Depends(current_placement), db: Session = Depends(get_db)):
    drive = db.get(Opportunity, drive_id)
    if drive is None or drive.kind != "campus":
        raise HTTPException(404, "Campus drive not found")
    students = placement_service.eligible_students(db, drive)
    return {
        "drive_id": drive.id,
        "count": len(students),
        "students": students,
        "note": "Only readiness-relevant fields are shown. Private conversations and resumes are excluded.",
    }


@router.post("/placement/drives/{drive_id}/publish")
def publish_drive(drive_id: int, officer=Depends(current_placement), db: Session = Depends(get_db)):
    drive = db.get(Opportunity, drive_id)
    if drive is None or drive.kind != "campus":
        raise HTTPException(404, "Campus drive not found")
    drive.status = "published"
    drive.is_active = True
    db.commit()
    notified = placement_service.publish_notifications(db, drive)
    db.add(AuditLog(user_id=officer.user_id, action="publish_drive", resource=f"opportunity:{drive.id}"))
    db.commit()
    return {"status": "published", "students_notified": notified}


# ---------------------------------------------------------------------------
# System
# ---------------------------------------------------------------------------
@router.get("/health")
def health(db: Session = Depends(get_db)):
    from ...ai.embeddings import service as embeddings

    try:
        db.execute(__import__("sqlalchemy").text("SELECT 1"))
        database = "ok"
    except Exception as exc:  # pragma: no cover
        database = f"error: {type(exc).__name__}"
    return {
        "status": "ok" if database == "ok" else "degraded",
        "database": database,
        "embeddings": {"available": embeddings.available, "error": embeddings.load_error, "dimension": 384},
        "time": dt.datetime.now(dt.timezone.utc).isoformat(),
    }


@router.get("/health/models")
async def model_health(user: User = Depends(get_current_user)):
    from ...ai.embeddings import service as embeddings
    from ...ai.ollama import client as llm

    ollama = await llm.health()
    return {
        "embeddings": {
            "model": "sentence-transformers/all-MiniLM-L6-v2",
            "local_path": str(embeddings._model_dir),
            "available": embeddings.available,
            "error": embeddings.load_error,
        },
        "generation": {"model": llm.model, **ollama},
    }


@router.get("/admin/audit")
def audit_log(limit: int = 50, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role == "student":
        rows = db.query(AuditLog).filter(AuditLog.user_id == user.id).order_by(AuditLog.id.desc()).limit(limit).all()
    elif user.role == "faculty":
        raise HTTPException(403, "The audit log is not available to faculty accounts")
    else:
        rows = db.query(AuditLog).order_by(AuditLog.id.desc()).limit(limit).all()
    return [
        {
            "id": row.id,
            "action": row.action,
            "resource": row.resource,
            "user_id": row.user_id,
            "created_at": row.created_at.isoformat() if row.created_at else None,
        }
        for row in rows
    ]
