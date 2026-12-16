"""Career role readiness, gaps and roadmap assembly from stored evidence."""

from __future__ import annotations

from typing import Dict, List, Optional

from sqlalchemy.orm import Session

from ..algorithms.gap import find_gaps
from ..algorithms.graph import build_roadmap
from ..algorithms.readiness import compute_readiness
from ..db.models import CareerRole, StudentProfile
from . import skills as skill_service


def role_or_404(db: Session, role_id: int) -> CareerRole:
    role = db.get(CareerRole, role_id)
    if role is None:
        from fastapi import HTTPException

        raise HTTPException(404, "Career role not found")
    return role


def readiness_for_role(db: Session, student: StudentProfile, role: CareerRole) -> dict:
    required = skill_service.role_requirements(db, role.id)
    states = skill_service.student_states(db, student.id)
    result = compute_readiness(role.slug, role.title, required, states)
    return {
        "role_slug": role.slug,
        "role_title": role.title,
        "readiness": result.readiness,
        "weighted_coverage": result.weighted_coverage,
        "confidence": result.confidence,
        "counts": result.counts,
        "note": result.note,
        "skills": [
            {
                "slug": item.slug,
                "name": item.name,
                "required_level": item.required_level,
                "student_level": item.student_level,
                "weight": item.weight,
                "status": item.status,
                "coverage": item.coverage,
                "adjusted": item.adjusted,
                "classification": item.classification,
            }
            for item in result.breakdown
        ],
    }


def all_role_matches(db: Session, student: StudentProfile, limit: int = 8) -> List[dict]:
    roles = db.query(CareerRole).filter(CareerRole.is_active.is_(True)).all()
    matches = [readiness_for_role(db, student, role) for role in roles]
    matches.sort(key=lambda item: item["readiness"], reverse=True)
    return matches[:limit]


def gap_analysis(db: Session, student: StudentProfile, role: CareerRole) -> dict:
    required = skill_service.role_requirements(db, role.id)
    states = skill_service.student_states(db, student.id)
    prereqs = skill_service.prerequisite_map(db)
    result = find_gaps(required, states, prereqs)
    gaps = [
        {
            "slug": gap.slug,
            "name": gap.name,
            "required_level": gap.required_level,
            "student_level": gap.student_level,
            "classification": gap.classification,
            "priority": gap.priority,
            "unlocks": gap.prerequisite_of,
        }
        for gap in result["gaps"]
    ]
    # Attach the best verified learning resource per gap so the UI can act.
    from ..db.models import LearningResource, Skill

    for gap in gaps:
        resource = (
            db.query(LearningResource)
            .join(Skill, Skill.id == LearningResource.skill_id)
            .filter(Skill.slug == gap["slug"])
            .order_by(LearningResource.cost.asc(), LearningResource.id.asc())
            .first()
        )
        gap["resource"] = (
            {"title": resource.title, "url": resource.url, "provider": resource.provider, "cost": resource.cost}
            if resource
            else None
        )
    return {
        "role_slug": role.slug,
        "role_title": role.title,
        "readiness": result["readiness"],
        "counts": result["counts"],
        "total_gaps": result["total_gaps"],
        "gaps": gaps,
        "note": result["note"],
    }


def roadmap(db: Session, student: StudentProfile, role: CareerRole) -> dict:
    required = skill_service.role_requirements(db, role.id)
    states = skill_service.student_states(db, student.id)
    coverage = skill_service.coverage_by_slug(states, required)
    prereqs = skill_service.prerequisite_map(db)
    reverse = skill_service.reverse_map(prereqs)

    required_map = {
        item.slug: {
            "name": item.name,
            "weight": item.weight,
            "required_level": item.required_level,
            "coverage": coverage.get(item.slug, 0.0),
        }
        for item in required
    }
    levels = {slug: state.level for slug, state in states.items()}
    roadmap_data = build_roadmap(required_map, prereqs, reverse, levels)
    readiness = compute_readiness(role.slug, role.title, required, states)

    return {
        "role": {"slug": role.slug, "title": role.title},
        "readiness": readiness.readiness,
        "nodes": [
            {
                "slug": node.slug,
                "name": node.name,
                "status": node.status,
                "priority": node.priority,
                "depth": node.depth,
                "coverage": node.coverage,
                "weight": node.weight,
                "unlocks": node.unlocks,
                "prerequisites": node.prerequisites,
            }
            for node in roadmap_data["nodes"]
        ],
        "edges": [{"from": source, "to": target} for source, target in roadmap_data["edges"]],
        "next": roadmap_data["next"],
        "blocked": roadmap_data["blocked"],
        "completed": roadmap_data["completed"],
        "cycles": roadmap_data["cycles"],
        "note": "The graph is generated from stored competencies and the role prerequisite graph.",
    }
