"""Public catalog: institutions, curriculum structure, roles and skills."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from ...core.deps import get_current_user
from ...db.base import get_db
from ...db.models import (
    CareerRole,
    CareerRoleSkill,
    Concept,
    Department,
    Institution,
    LearningResource,
    Regulation,
    Skill,
    Subject,
    Unit,
    User,
)

router = APIRouter(prefix="/catalog", tags=["catalog"])


@router.get("/institutions")
def institutions(db: Session = Depends(get_db)):
    rows = db.query(Institution).order_by(Institution.name).all()
    return [{"id": row.id, "name": row.name, "short_name": row.short_name, "city": row.city} for row in rows]


@router.get("/departments")
def departments(institution_id: Optional[int] = None, db: Session = Depends(get_db)):
    query = db.query(Department)
    if institution_id:
        query = query.filter(Department.institution_id == institution_id)
    return [
        {"id": row.id, "name": row.name, "code": row.code, "degree": row.degree, "institution_id": row.institution_id}
        for row in query.order_by(Department.name).all()
    ]


@router.get("/regulations")
def regulations(department_id: int, db: Session = Depends(get_db)):
    rows = db.query(Regulation).filter(Regulation.department_id == department_id).all()
    return [
        {"id": row.id, "code": row.code, "year": row.year, "source_note": row.source_note} for row in rows
    ]


@router.get("/subjects")
def subjects(
    department_id: Optional[int] = None,
    semester: Optional[int] = None,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    query = db.query(Subject)
    if department_id:
        query = query.filter(Subject.department_id == department_id)
    if semester:
        query = query.filter(Subject.semester == semester)
    rows = query.order_by(Subject.semester, Subject.title).all()
    return [
        {
            "id": row.id,
            "code": row.code,
            "title": row.title,
            "semester": row.semester,
            "credits": row.credits,
            "description": row.description,
            "verification_status": row.verification_status,
            "source_ref": row.source_ref,
            "concept_count": sum(len(unit.concepts) for unit in row.units),
        }
        for row in rows
    ]


@router.get("/subjects/{subject_id}")
def subject_detail(subject_id: int, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    subject = db.get(Subject, subject_id)
    if subject is None:
        raise HTTPException(404, "Subject not found")
    return {
        "id": subject.id,
        "code": subject.code,
        "title": subject.title,
        "semester": subject.semester,
        "credits": subject.credits,
        "description": subject.description,
        "learning_outcomes": subject.learning_outcomes,
        "verification_status": subject.verification_status,
        "source_ref": subject.source_ref,
        "units": [
            {
                "id": unit.id,
                "number": unit.number,
                "title": unit.title,
                "hours": unit.hours,
                "concepts": [
                    {
                        "id": concept.id,
                        "name": concept.name,
                        "description": concept.description,
                        "learning_outcome": concept.learning_outcome,
                        "industry_note": concept.industry_note,
                    }
                    for concept in sorted(unit.concepts, key=lambda item: item.id)
                ],
            }
            for unit in sorted(subject.units, key=lambda item: item.number)
        ],
    }


@router.get("/concepts/{concept_id}")
def concept_detail(concept_id: int, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    concept = db.get(Concept, concept_id)
    if concept is None:
        raise HTTPException(404, "Concept not found")
    from ...db.models import ConceptSkill

    linked = (
        db.query(ConceptSkill, Skill)
        .join(Skill, Skill.id == ConceptSkill.skill_id)
        .filter(ConceptSkill.concept_id == concept.id)
        .order_by(ConceptSkill.strength.desc())
        .all()
    )
    return {
        "id": concept.id,
        "name": concept.name,
        "description": concept.description,
        "learning_outcome": concept.learning_outcome,
        "industry_note": concept.industry_note,
        "unit": {"id": concept.unit.id, "title": concept.unit.title, "number": concept.unit.number},
        "subject": {
            "id": concept.unit.subject_id,
            "title": concept.unit.subject.title,
            "semester": concept.unit.subject.semester,
            "verification_status": concept.unit.subject.verification_status,
        },
        "skills": [
            {
                "slug": skill.slug,
                "name": skill.name,
                "strength": round(link.strength or 0, 3),
                "method": link.method,
            }
            for link, skill in linked
        ],
    }


@router.get("/roles")
def roles(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    rows = db.query(CareerRole).filter(CareerRole.is_active.is_(True)).order_by(CareerRole.title).all()
    return [
        {
            "id": row.id,
            "title": row.title,
            "slug": row.slug,
            "description": row.description,
            "typical_tools": row.typical_tools,
            "skill_count": len(row.skills),
            "source_note": row.source_note,
        }
        for row in rows
    ]


@router.get("/roles/{slug}")
def role_detail(slug: str, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    role = db.query(CareerRole).filter(CareerRole.slug == slug).first()
    if role is None:
        raise HTTPException(404, "Career role not found")
    skills = (
        db.query(CareerRoleSkill, Skill)
        .join(Skill, Skill.id == CareerRoleSkill.skill_id)
        .filter(CareerRoleSkill.role_id == role.id)
        .all()
    )
    return {
        "id": role.id,
        "title": role.title,
        "slug": role.slug,
        "description": role.description,
        "responsibilities": role.responsibilities,
        "typical_tools": role.typical_tools,
        "project_ideas": role.project_ideas,
        "interview_topics": role.interview_topics,
        "related_concepts": role.related_concepts,
        "source_note": role.source_note,
        "skills": [
            {
                "slug": skill.slug,
                "name": skill.name,
                "category": skill.category,
                "weight": link.weight,
                "required_level": link.required_level,
                "core": link.is_core,
            }
            for link, skill in skills
        ],
    }


@router.get("/skills")
def skills(db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    rows = db.query(Skill).order_by(Skill.category, Skill.name).all()
    return [
        {"id": row.id, "slug": row.slug, "name": row.name, "category": row.category, "description": row.description}
        for row in rows
    ]


@router.get("/resources")
def resources(skill: Optional[str] = None, db: Session = Depends(get_db), _: User = Depends(get_current_user)):
    query = db.query(LearningResource)
    if skill:
        query = query.join(Skill, Skill.id == LearningResource.skill_id).filter(Skill.slug == skill)
    rows = query.order_by(LearningResource.cost, LearningResource.title).limit(120).all()
    return [
        {
            "id": row.id,
            "title": row.title,
            "url": row.url,
            "provider": row.provider,
            "kind": row.kind,
            "cost": row.cost,
            "level": row.level,
            "description": row.description,
            "skill_id": row.skill_id,
        }
        for row in rows
    ]
