"""Skill catalog access, matching index and student coverage."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List, Optional, Sequence

from sqlalchemy.orm import Session

from ..algorithms.matching import SkillRecord, build_index
from ..algorithms.readiness import StudentSkillState
from ..db.models import CareerRole, CareerRoleSkill, Skill, SkillAlias, StudentSkill


def load_records(db: Session) -> List[SkillRecord]:
    skills = db.query(Skill).order_by(Skill.id).all()
    aliases: Dict[int, List[str]] = {}
    for alias in db.query(SkillAlias).all():
        aliases.setdefault(alias.skill_id, []).append(alias.alias)
    return [
        SkillRecord(slug=skill.slug, name=skill.name, aliases=aliases.get(skill.id, []), embedding=skill.embedding)
        for skill in skills
    ]


def index_for(db: Session) -> Dict[str, object]:
    return build_index(load_records(db))


def skill_map(db: Session) -> Dict[str, Skill]:
    return {skill.slug: skill for skill in db.query(Skill).all()}


def student_states(db: Session, student_id: int) -> Dict[str, StudentSkillState]:
    rows = db.query(StudentSkill, Skill).join(Skill, Skill.id == StudentSkill.skill_id).filter(
        StudentSkill.student_id == student_id
    ).all()
    return {
        skill.slug: StudentSkillState(
            slug=skill.slug, level=row.level, status=row.status, confidence=row.confidence
        )
        for row, skill in rows
    }


@dataclass
class RoleRequirementSet:
    role: CareerRole
    required: list


def role_requirements(db: Session, role_id: int):
    rows = (
        db.query(CareerRoleSkill, Skill)
        .join(Skill, Skill.id == CareerRoleSkill.skill_id)
        .filter(CareerRoleSkill.role_id == role_id)
        .all()
    )
    from ..algorithms.readiness import RequiredSkill

    return [
        RequiredSkill(
            slug=skill.slug,
            name=skill.name,
            required_level=link.required_level,
            weight=link.weight,
            is_core=link.is_core,
        )
        for link, skill in rows
    ]


def prerequisite_map(db: Session) -> Dict[str, List[str]]:
    from ..db.models import SkillPrerequisite

    lookup = {skill.id: skill.slug for skill in db.query(Skill).all()}
    mapping: Dict[str, List[str]] = {}
    for edge in db.query(SkillPrerequisite).all():
        child = lookup.get(edge.skill_id)
        parent = lookup.get(edge.prerequisite_id)
        if child and parent:
            mapping.setdefault(child, []).append(parent)
    return mapping


def reverse_map(prerequisites: Dict[str, List[str]]) -> Dict[str, List[str]]:
    reverse: Dict[str, List[str]] = {}
    for child, parents in prerequisites.items():
        for parent in parents:
            reverse.setdefault(parent, []).append(child)
    return reverse


def coverage_by_slug(states: Dict[str, StudentSkillState], required) -> Dict[str, float]:
    """Coverage of each required skill, adjusted for evidence status."""
    from ..algorithms.readiness import STATUS_FACTOR

    coverage: Dict[str, float] = {}
    for requirement in required:
        state = states.get(requirement.slug)
        if state is None:
            coverage[requirement.slug] = 0.0
            continue
        required_level = max(requirement.required_level, 1)
        base = min(state.level / required_level, 1.0)
        factor = STATUS_FACTOR.get(state.status, 0.0) * (0.6 + 0.4 * min(max(state.confidence, 0.0), 1.0))
        coverage[requirement.slug] = round(min(base * factor, 1.0), 3)
    return coverage


def ensure_student_skill(db: Session, student_id: int, skill_id: int) -> StudentSkill:
    row = (
        db.query(StudentSkill)
        .filter(StudentSkill.student_id == student_id, StudentSkill.skill_id == skill_id)
        .first()
    )
    if row is None:
        row = StudentSkill(student_id=student_id, skill_id=skill_id)
        db.add(row)
        db.flush()
    return row
