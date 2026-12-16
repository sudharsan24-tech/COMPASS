"""AI study companion, assessments, skills and project evidence."""

from __future__ import annotations

import datetime as dt
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from ...ai.embeddings import service as embeddings
from ...ai.ollama import client as llm
from ...ai.tutor import answer_question, explain_industry_application
from ...algorithms.rubric import DEFAULT_PROJECT_RUBRIC, level_from_ratio, score_rubric
from ...core.deps import current_student, current_faculty
from ...db.base import get_db
from ...db.models import (
    AIConversation,
    AIMessage,
    Assessment,
    AssessmentAttempt,
    Concept,
    LearningResource,
    ProjectSubmission,
    Skill,
    StudentSkill,
    StudentProfile,
    Subject,
)
from ...schemas import (
    AssessmentSubmit,
    GenerateAssessmentRequest,
    ProjectCreate,
    ProjectReview,
    SelfReportRequest,
    TutorRequest,
)
from ...services import assessment as assessment_service
from ...services import skills as skill_service
from ...services.competency import record_evidence, self_report

router = APIRouter(tags=["academics"])


# ---------------------------------------------------------------------------
# Tutor
# ---------------------------------------------------------------------------
@router.post("/tutor/chat")
async def tutor_chat(payload: TutorRequest, student=Depends(current_student), db: Session = Depends(get_db)):
    concept = db.get(Concept, payload.concept_id) if payload.concept_id else None
    if payload.concept_id and concept is None:
        raise HTTPException(404, "Concept not found")
    subject = db.get(Subject, payload.subject_id) if payload.subject_id else (concept.unit.subject if concept else None)
    conversation = None
    if payload.conversation_id:
        conversation = (
            db.query(AIConversation)
            .filter(AIConversation.id == payload.conversation_id, AIConversation.student_id == student.id)
            .first()
        )
        if conversation is None:
            raise HTTPException(404, "Conversation not found")
    if conversation is None:
        conversation = AIConversation(
            student_id=student.id,
            title=payload.question[:80],
            subject_id=subject.id if subject else None,
            concept_id=concept.id if concept else None,
        )
        db.add(conversation)
        db.flush()

    db.add(AIMessage(conversation_id=conversation.id, role="user", content=payload.question))
    db.commit()

    result = await answer_question(
        db,
        question=payload.question,
        student=student,
        concept=concept,
        subject=subject,
        conversation=conversation,
        difficulty=payload.difficulty,
    )
    db.add(
        AIMessage(
            conversation_id=conversation.id,
            role="assistant",
            content=result.answer,
            sources=result.sources,
            latency_ms=result.latency_ms,
            model=result.model,
        )
    )
    db.commit()
    return {
        "conversation_id": conversation.id,
        "answer": result.answer,
        "sources": result.sources,
        "grounded": result.grounded,
        "degraded": result.degraded,
        "latency_ms": result.latency_ms,
    }


@router.post("/tutor/industry-application/{concept_id}")
async def industry_application(concept_id: int, student=Depends(current_student), db: Session = Depends(get_db)):
    concept = db.get(Concept, concept_id)
    if concept is None:
        raise HTTPException(404, "Concept not found")
    return await explain_industry_application(db, concept, student)


@router.get("/tutor/conversations")
def conversations(student=Depends(current_student), db: Session = Depends(get_db)):
    rows = (
        db.query(AIConversation)
        .filter(AIConversation.student_id == student.id)
        .order_by(AIConversation.id.desc())
        .limit(20)
        .all()
    )
    return [{"id": row.id, "title": row.title, "created_at": row.created_at.isoformat() if row.created_at else None} for row in rows]


@router.get("/tutor/conversations/{conversation_id}")
def conversation_detail(conversation_id: int, student=Depends(current_student), db: Session = Depends(get_db)):
    conversation = (
        db.query(AIConversation)
        .filter(AIConversation.id == conversation_id, AIConversation.student_id == student.id)
        .first()
    )
    if conversation is None:
        raise HTTPException(404, "Conversation not found")
    messages = (
        db.query(AIMessage)
        .filter(AIMessage.conversation_id == conversation.id)
        .order_by(AIMessage.id)
        .all()
    )
    return {
        "id": conversation.id,
        "title": conversation.title,
        "messages": [
            {"role": message.role, "content": message.content, "sources": message.sources, "at": message.created_at.isoformat() if message.created_at else None}
            for message in messages
        ],
    }


# ---------------------------------------------------------------------------
# Assessments
# ---------------------------------------------------------------------------
@router.get("/assessments")
def list_assessments(
    concept_id: Optional[int] = None,
    subject_id: Optional[int] = None,
    student=Depends(current_student),
    db: Session = Depends(get_db),
):
    query = db.query(Assessment).filter(Assessment.status.in_(("published", "draft")))
    if concept_id:
        query = query.filter(Assessment.concept_id == concept_id)
    if subject_id:
        query = query.filter(Assessment.subject_id == subject_id)
    rows = query.order_by(Assessment.id.desc()).limit(60).all()
    return [
        {
            "id": row.id,
            "title": row.title,
            "kind": row.kind,
            "difficulty": row.difficulty,
            "concept": row.concept.name if row.concept else None,
            "question_count": len(row.questions),
            "generated_by": row.generated_by,
        }
        for row in rows
    ]


@router.get("/assessments/{assessment_id}")
def get_assessment(assessment_id: int, student=Depends(current_student), db: Session = Depends(get_db)):
    assessment = db.get(Assessment, assessment_id)
    if assessment is None:
        raise HTTPException(404, "Assessment not found")
    return assessment_service.serialize_assessment(assessment)


@router.post("/assessments/{assessment_id}/submit")
def submit_assessment(
    assessment_id: int, payload: AssessmentSubmit, student=Depends(current_student), db: Session = Depends(get_db)
):
    assessment = db.get(Assessment, assessment_id)
    if assessment is None:
        raise HTTPException(404, "Assessment not found")
    return assessment_service.submit_attempt(db, student, assessment, payload.answers)


@router.post("/assessments/generate")
async def generate_assessment(
    payload: GenerateAssessmentRequest, student=Depends(current_student), db: Session = Depends(get_db)
):
    concept = db.get(Concept, payload.concept_id)
    if concept is None:
        raise HTTPException(404, "Concept not found")
    assessment = await assessment_service.generate_assessment(
        db,
        concept=concept,
        kind=payload.kind,
        difficulty=payload.difficulty,
        count=payload.count,
        author_id=student.user_id,
    )
    return assessment_service.serialize_assessment(assessment)


@router.get("/assessments/me/attempts")
def my_attempts(student=Depends(current_student), db: Session = Depends(get_db)):
    rows = (
        db.query(AssessmentAttempt)
        .filter(AssessmentAttempt.student_id == student.id)
        .order_by(AssessmentAttempt.id.desc())
        .limit(30)
        .all()
    )
    return [
        {
            "id": row.id,
            "assessment_id": row.assessment_id,
            "score": row.score,
            "status": row.status,
            "submitted_at": row.submitted_at.isoformat() if row.submitted_at else None,
            "feedback": row.feedback,
        }
        for row in rows
    ]


# ---------------------------------------------------------------------------
# Skills and evidence
# ---------------------------------------------------------------------------
@router.get("/skills/me")
def my_skills(student=Depends(current_student), db: Session = Depends(get_db)):
    rows = (
        db.query(StudentSkill, Skill)
        .join(Skill, Skill.id == StudentSkill.skill_id)
        .filter(StudentSkill.student_id == student.id)
        .order_by(StudentSkill.level.desc())
        .all()
    )
    return [
        {
            "slug": skill.slug,
            "name": skill.name,
            "category": skill.category,
            "level": row.level,
            "status": row.status,
            "confidence": row.confidence,
            "evidence_count": row.evidence_count,
            "last_evidence_at": row.last_evidence_at.isoformat() if row.last_evidence_at else None,
        }
        for row, skill in rows
    ]


@router.post("/skills/me/self-report")
def report_skill(payload: SelfReportRequest, student=Depends(current_student), db: Session = Depends(get_db)):
    if db.query(Skill).filter(Skill.slug == payload.skill_slug).first() is None:
        raise HTTPException(404, "Skill not found")
    row = self_report(db, student, payload.skill_slug)
    if row is None:
        raise HTTPException(400, "Could not record the self report")
    db.commit()
    return {
        "slug": payload.skill_slug,
        "level": row.level,
        "status": row.status,
        "note": "A self report is weak evidence. Verify it with an assessment or a reviewed project.",
    }


@router.get("/skills/me/evidence")
def my_evidence(student=Depends(current_student), db: Session = Depends(get_db)):
    from ...db.models import CompetencyEvidence

    rows = (
        db.query(CompetencyEvidence, Skill)
        .join(Skill, Skill.id == CompetencyEvidence.skill_id)
        .filter(CompetencyEvidence.student_id == student.id)
        .order_by(CompetencyEvidence.id.desc())
        .limit(100)
        .all()
    )
    return [
        {
            "id": evidence.id,
            "skill": skill.name,
            "slug": skill.slug,
            "source_type": evidence.source_type,
            "source_ref": evidence.source_ref,
            "level": evidence.level_awarded,
            "confidence": evidence.confidence,
            "verified": evidence.is_verified,
            "created_at": evidence.created_at.isoformat() if evidence.created_at else None,
            "note": evidence.note,
        }
        for evidence, skill in rows
    ]


# ---------------------------------------------------------------------------
# Projects
# ---------------------------------------------------------------------------
@router.get("/projects/me")
def my_projects(student=Depends(current_student), db: Session = Depends(get_db)):
    rows = (
        db.query(ProjectSubmission)
        .filter(ProjectSubmission.student_id == student.id)
        .order_by(ProjectSubmission.id.desc())
        .all()
    )
    return [
        {
            "id": row.id,
            "title": row.title,
            "description": row.description,
            "github_url": row.github_url,
            "live_url": row.live_url,
            "tech_tags": row.tech_tags,
            "skill_slugs": row.skill_slugs,
            "status": row.status,
            "score": row.score,
            "rubric": row.rubric,
            "review_note": row.review_note,
        }
        for row in rows
    ]


@router.post("/projects", status_code=201)
def create_project(payload: ProjectCreate, student=Depends(current_student), db: Session = Depends(get_db)):
    known = {skill.slug for skill in db.query(Skill).all()}
    unknown = [slug for slug in payload.skill_slugs if slug not in known]
    if unknown:
        raise HTTPException(422, f"Unknown skill slug(s): {', '.join(unknown[:5])}")
    project = ProjectSubmission(
        student_id=student.id,
        title=payload.title,
        description=payload.description,
        github_url=payload.github_url,
        live_url=payload.live_url,
        tech_tags=payload.tech_tags,
        skill_slugs=payload.skill_slugs,
        status="submitted",
    )
    db.add(project)
    db.commit()
    db.refresh(project)
    return {"id": project.id, "status": "submitted", "note": "A reviewer or a faculty member must score this project."}


@router.get("/projects/rubric")
def project_rubric():
    return {"criteria": DEFAULT_PROJECT_RUBRIC, "scale": "0..4 per criterion"}


@router.post("/projects/{project_id}/review")
def review_project(
    project_id: int,
    payload: ProjectReview,
    faculty=Depends(current_faculty),
    db: Session = Depends(get_db),
):
    project = db.get(ProjectSubmission, project_id)
    if project is None:
        raise HTTPException(404, "Project not found")
    scored = score_rubric(DEFAULT_PROJECT_RUBRIC, payload.rubric)
    project.rubric = scored
    project.score = round(scored["ratio"] * 100, 1)
    project.status = "reviewed" if payload.approve else "rejected"
    project.reviewer_id = faculty.user_id
    project.review_note = payload.note
    awarded = []
    if payload.approve:
        level = max(level_from_ratio(scored["ratio"]), 1)
        for slug in project.skill_slugs or []:
            evidence = record_evidence(
                db,
                project.student,
                skill_slug=slug,
                source_type="project",
                source_ref=f"Project review: {project.title}",
                level=level,
                confidence=0.65 + 0.3 * scored["ratio"],
                rubric=scored,
                note=payload.note,
                verified=True,
                actor_id=faculty.user_id,
            )
            if evidence:
                awarded.append({"skill": slug, "level": level})
    db.commit()
    return {"status": project.status, "score": project.score, "awarded_skills": awarded, "rubric": scored}
