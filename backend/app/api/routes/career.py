"""Career matching, roadmap, opportunities, resume and interview routes."""

from __future__ import annotations

import datetime as dt
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile
from sqlalchemy.orm import Session

from ...core import sync_guard
from ...core.deps import current_student
from ...db.base import get_db
from ...db.models import (
    CareerRole,
    InterviewSession,
    Opportunity,
    OpportunityApplication,
    OpportunityBookmark,
    OpportunitySource,
    OpportunitySyncRun,
    ResumeSuggestion,
    StudentProfile,
)
from ...schemas import ApplicationUpdate, InterviewAnswer, InterviewStart, ResumeContentUpdate, SuggestionDecision
from ...services import careers as career_service
from ...services import documents
from ...services import interview as interview_service
from ...services import resume as resume_service
from ...services.opportunities import recommend as recommend_service
from ...services.opportunities import sync as sync_service

router = APIRouter(tags=["career"])


def _resolve_role(db: Session, student: StudentProfile, role_id: Optional[int]) -> CareerRole:
    identifier = role_id or student.target_role_id
    if not identifier:
        raise HTTPException(422, "Set a target role in your profile first")
    return career_service.role_or_404(db, identifier)


# ---------------------------------------------------------------------------
# Roles, readiness, gaps, roadmap
# ---------------------------------------------------------------------------
@router.get("/careers/matches")
def matches(student=Depends(current_student), db: Session = Depends(get_db)):
    return {
        "target_role_id": student.target_role_id,
        "matches": career_service.all_role_matches(db, student),
        "note": "Readiness is weighted competency coverage from stored evidence. It is not a hiring probability.",
    }


@router.get("/careers/readiness/{role_id}")
def readiness(role_id: int, student=Depends(current_student), db: Session = Depends(get_db)):
    role = career_service.role_or_404(db, role_id)
    return career_service.readiness_for_role(db, student, role)


@router.get("/careers/gaps")
def gaps(role_id: Optional[int] = None, student=Depends(current_student), db: Session = Depends(get_db)):
    role = _resolve_role(db, student, role_id)
    return career_service.gap_analysis(db, student, role)


@router.get("/careers/roadmap")
def roadmap(role_id: Optional[int] = None, student=Depends(current_student), db: Session = Depends(get_db)):
    role = _resolve_role(db, student, role_id)
    return career_service.roadmap(db, student, role)


# ---------------------------------------------------------------------------
# Opportunities
# ---------------------------------------------------------------------------
@router.get("/opportunities/recommended")
def recommended(
    limit: int = Query(default=20, ge=1, le=60),
    include_ineligible: bool = False,
    student=Depends(current_student),
    db: Session = Depends(get_db),
):
    return recommend_service.recommend(db, student, limit=limit, include_ineligible=include_ineligible)


@router.get("/opportunities/sources")
def sources(student=Depends(current_student), db: Session = Depends(get_db)):
    rows = db.query(OpportunitySource).order_by(OpportunitySource.name).all()
    return [
        {
            "name": row.name,
            "kind": row.kind,
            "health": row.health,
            "enabled": row.is_enabled,
            "last_success_at": row.last_success_at.isoformat() if row.last_success_at else None,
            "last_error": row.last_error,
        }
        for row in rows
    ]


@router.get("/opportunities/sync/runs")
def sync_runs(limit: int = 20, student=Depends(current_student), db: Session = Depends(get_db)):
    rows = db.query(OpportunitySyncRun).order_by(OpportunitySyncRun.id.desc()).limit(limit).all()
    return [
        {
            "id": row.id,
            "source_id": row.source_id,
            "status": row.status,
            "fetched": row.fetched,
            "created": row.created,
            "updated": row.updated,
            "deactivated": row.deactivated,
            "message": row.message,
            "started_at": row.started_at.isoformat() if row.started_at else None,
        }
        for row in rows
    ]


@router.post("/opportunities/sync")
async def trigger_sync(student=Depends(current_student), db: Session = Depends(get_db)):
    if not sync_guard.acquire():
        raise HTTPException(429, "A sync ran recently. Try again in a few minutes.")
    return {"results": await sync_service.sync_all(db)}


@router.get("/opportunities/me/bookmarks")
def bookmarks(student=Depends(current_student), db: Session = Depends(get_db)):
    rows = (
        db.query(OpportunityBookmark, Opportunity)
        .join(Opportunity, Opportunity.id == OpportunityBookmark.opportunity_id)
        .filter(OpportunityBookmark.student_id == student.id)
        .all()
    )
    return [
        {"id": item.id, "title": item.title, "company": item.company_name, "apply_url": item.apply_url}
        for _, item in rows
    ]


@router.get("/opportunities/me/applications")
def my_applications(student=Depends(current_student), db: Session = Depends(get_db)):
    rows = (
        db.query(OpportunityApplication, Opportunity)
        .join(Opportunity, Opportunity.id == OpportunityApplication.opportunity_id)
        .filter(OpportunityApplication.student_id == student.id)
        .order_by(OpportunityApplication.id.desc())
        .all()
    )
    return [
        {
            "opportunity_id": item.id,
            "title": item.title,
            "company": item.company_name,
            "status": application.status,
            "note": application.note,
            "applied_at": application.applied_at.isoformat() if application.applied_at else None,
            "deadline": item.deadline.isoformat() if item.deadline else None,
        }
        for application, item in rows
    ]


@router.post("/opportunities/{opportunity_id}/bookmark")
def toggle_bookmark(opportunity_id: int, student=Depends(current_student), db: Session = Depends(get_db)):
    if db.get(Opportunity, opportunity_id) is None:
        raise HTTPException(404, "Opportunity not found")
    row = (
        db.query(OpportunityBookmark)
        .filter(OpportunityBookmark.student_id == student.id, OpportunityBookmark.opportunity_id == opportunity_id)
        .first()
    )
    if row:
        db.delete(row)
        db.commit()
        return {"bookmarked": False}
    db.add(OpportunityBookmark(student_id=student.id, opportunity_id=opportunity_id))
    db.commit()
    return {"bookmarked": True}


@router.post("/opportunities/{opportunity_id}/application")
def track_application(
    opportunity_id: int,
    payload: ApplicationUpdate,
    student=Depends(current_student),
    db: Session = Depends(get_db),
):
    item = db.get(Opportunity, opportunity_id)
    if item is None:
        raise HTTPException(404, "Opportunity not found")
    row = (
        db.query(OpportunityApplication)
        .filter(
            OpportunityApplication.student_id == student.id,
            OpportunityApplication.opportunity_id == opportunity_id,
        )
        .first()
    )
    now = dt.datetime.now(dt.timezone.utc)
    if row is None:
        row = OpportunityApplication(
            student_id=student.id,
            opportunity_id=opportunity_id,
            status=payload.status,
            note=payload.note,
            applied_at=now if payload.status == "applied" else None,
        )
        db.add(row)
    else:
        row.status = payload.status
        row.note = payload.note or row.note
        if payload.status == "applied" and row.applied_at is None:
            row.applied_at = now
    db.commit()
    return {"status": row.status, "applied_at": row.applied_at.isoformat() if row.applied_at else None}


@router.get("/opportunities/{opportunity_id}")
def opportunity_detail(opportunity_id: int, student=Depends(current_student), db: Session = Depends(get_db)):
    item = db.get(Opportunity, opportunity_id)
    if item is None:
        raise HTTPException(404, "Opportunity not found")
    from ...algorithms.eligibility import evaluate

    bookmark = (
        db.query(OpportunityBookmark)
        .filter(OpportunityBookmark.student_id == student.id, OpportunityBookmark.opportunity_id == item.id)
        .first()
    )
    application = (
        db.query(OpportunityApplication)
        .filter(OpportunityApplication.student_id == student.id, OpportunityApplication.opportunity_id == item.id)
        .first()
    )
    eligibility = evaluate(
        recommend_service.student_facts(db, student),
        eligible_departments=item.eligible_departments,
        min_cgpa=item.min_cgpa,
        max_backlogs=item.max_backlogs,
        graduation_year=item.graduation_year,
        deadline=item.deadline,
    )
    return {
        "id": item.id,
        "kind": item.kind,
        "title": item.title,
        "company": item.company_name,
        "location": item.location,
        "is_remote": item.is_remote,
        "description": item.description,
        "employment_type": item.employment_type,
        "apply_url": item.apply_url,
        "posted_at": item.posted_at.isoformat() if item.posted_at else None,
        "deadline": item.deadline.isoformat() if item.deadline else None,
        "synced_at": item.synced_at.isoformat() if item.synced_at else None,
        "source": item.source.name if item.source else None,
        "source_health": item.source.health if item.source else None,
        "ctc": item.ctc,
        "vacancies": item.vacancies,
        "required_skills": item.required_skills,
        "preferred_skills": item.preferred_skills,
        "rounds": item.rounds,
        "eligibility": {"status": eligibility.status, "reasons": eligibility.reasons, "failed": eligibility.failed},
        "bookmarked": bookmark is not None,
        "application_status": application.status if application else None,
        "note": "Salary, vacancy and eligibility fields appear only when the source publishes them.",
    }


# ---------------------------------------------------------------------------
# Resume
# ---------------------------------------------------------------------------
@router.get("/resume/me")
def my_resume(student=Depends(current_student), db: Session = Depends(get_db)):
    profile = resume_service.get_or_create(db, student)
    quality = resume_service.refresh_quality(db, profile)
    db.commit()
    suggestions = (
        db.query(ResumeSuggestion)
        .filter(ResumeSuggestion.student_id == student.id)
        .order_by(ResumeSuggestion.id.desc())
        .limit(20)
        .all()
    )
    return {
        "headline": profile.headline,
        "summary": profile.summary,
        "content": profile.content,
        "quality": quality,
        "suggestions": [
            {
                "id": row.id,
                "section": row.section,
                "proposed_text": row.proposed_text,
                "rationale": row.rationale,
                "status": row.status,
                "created_at": row.created_at.isoformat() if row.created_at else None,
            }
            for row in suggestions
        ],
        "note": "Resume content is built from stored evidence. Suggestions need your approval.",
    }


@router.put("/resume/me")
def save_resume(payload: ResumeContentUpdate, student=Depends(current_student), db: Session = Depends(get_db)):
    profile = resume_service.get_or_create(db, student)
    if payload.headline is not None:
        profile.headline = payload.headline
    if payload.summary is not None:
        profile.summary = payload.summary
    content = dict(profile.content or {})
    content.update(payload.content)
    if payload.headline is not None:
        content["headline"] = payload.headline
    if payload.summary is not None:
        content["summary"] = payload.summary
    profile.content = content
    quality = resume_service.refresh_quality(db, profile)
    db.commit()
    return {"status": "saved", "quality": quality}


@router.post("/resume/me/suggestions/{suggestion_id}")
def decide_suggestion(
    suggestion_id: int,
    payload: SuggestionDecision,
    student=Depends(current_student),
    db: Session = Depends(get_db),
):
    suggestion = db.get(ResumeSuggestion, suggestion_id)
    if suggestion is None or suggestion.student_id != student.id:
        raise HTTPException(404, "Suggestion not found")
    if suggestion.status != "pending":
        raise HTTPException(409, "This suggestion is already decided")
    profile = resume_service.get_or_create(db, student)
    if payload.action == "reject":
        suggestion.status = "rejected"
        suggestion.decided_at = dt.datetime.now(dt.timezone.utc)
        db.commit()
        return {"status": "rejected"}
    if payload.edited_text:
        suggestion.proposed_text = payload.edited_text
    try:
        return resume_service.approve_suggestion(db, profile, suggestion)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc


@router.post("/resume/me/version")
def save_resume_version(student=Depends(current_student), db: Session = Depends(get_db)):
    profile = resume_service.get_or_create(db, student)
    version = resume_service.save_version(db, profile, "Manual save", student.user_id)
    return {"version": version.version}


@router.post("/resume/me/upload")
async def upload_resume(
    file: UploadFile = File(...),
    student=Depends(current_student),
    db: Session = Depends(get_db),
):
    data = await file.read()
    try:
        extracted = documents.extract(data, file.filename or "resume.pdf")
    except documents.DocumentError as exc:
        raise HTTPException(422, str(exc)) from exc
    profile = resume_service.get_or_create(db, student)
    preview = resume_service.import_resume_text(db, profile, extracted.text)
    preview["extraction"] = {"pages": extracted.pages, "method": extracted.method, "warnings": extracted.warnings}
    return preview


@router.get("/resume/me/export.pdf")
def export_pdf(student=Depends(current_student), db: Session = Depends(get_db)):
    profile = resume_service.get_or_create(db, student)
    data = documents.build_resume_pdf(profile.content or {})
    profile.last_exported_at = dt.datetime.now(dt.timezone.utc)
    db.commit()
    return Response(
        content=data,
        media_type="application/pdf",
        headers={"Content-Disposition": 'attachment; filename="compass-resume.pdf"'},
    )


@router.get("/resume/me/export.docx")
def export_docx(student=Depends(current_student), db: Session = Depends(get_db)):
    profile = resume_service.get_or_create(db, student)
    data = documents.build_resume_docx(profile.content or {})
    return Response(
        content=data,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": 'attachment; filename="compass-resume.docx"'},
    )


# ---------------------------------------------------------------------------
# Interviews
# ---------------------------------------------------------------------------
@router.post("/interviews/start")
async def start_interview(payload: InterviewStart, student=Depends(current_student), db: Session = Depends(get_db)):
    role = _resolve_role(db, student, payload.role_id) if (payload.role_id or student.target_role_id) else None
    session = await interview_service.start_session(db, student, role, payload.mode, payload.count)
    return {
        "id": session.id,
        "mode": session.mode,
        "role": role.title if role else None,
        "current_index": session.current_index,
        "first_question": session.turns[0].question if session.turns else None,
        "note": "Practice questions are role-based. They are not real company interview questions.",
    }


@router.post("/interviews/{session_id}/answer")
async def answer_interview(
    session_id: int, payload: InterviewAnswer, student=Depends(current_student), db: Session = Depends(get_db)
):
    session = db.get(InterviewSession, session_id)
    if session is None or session.student_id != student.id:
        raise HTTPException(404, "Interview session not found")
    if session.status != "active":
        raise HTTPException(409, "This session is complete")
    return await interview_service.submit_answer(db, session, payload.answer)


@router.get("/interviews/me/history")
def interview_history(student=Depends(current_student), db: Session = Depends(get_db)):
    rows = (
        db.query(InterviewSession)
        .filter(InterviewSession.student_id == student.id)
        .order_by(InterviewSession.id.desc())
        .limit(20)
        .all()
    )
    return [
        {
            "id": row.id,
            "mode": row.mode,
            "status": row.status,
            "score": row.score,
            "created_at": row.created_at.isoformat() if row.created_at else None,
        }
        for row in rows
    ]


@router.get("/interviews/{session_id}")
def interview_detail(session_id: int, student=Depends(current_student), db: Session = Depends(get_db)):
    session = db.get(InterviewSession, session_id)
    if session is None or session.student_id != student.id:
        raise HTTPException(404, "Interview session not found")
    turns = sorted(session.turns, key=lambda turn: turn.index)
    return {
        "id": session.id,
        "mode": session.mode,
        "status": session.status,
        "score": session.score,
        "feedback": session.feedback,
        "current_index": session.current_index,
        "turns": [
            {
                "index": turn.index,
                "question": turn.question,
                "answer": turn.answer,
                "score": turn.score,
                "feedback": turn.feedback,
                "rubric": turn.rubric,
            }
            for turn in turns
        ],
    }
