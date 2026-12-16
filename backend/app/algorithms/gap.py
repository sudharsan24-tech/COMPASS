"""Skill-gap analysis with prerequisite awareness."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Dict, List, Set

from .readiness import RequiredSkill, StudentSkillState, compute_readiness


@dataclass
class SkillGap:
    slug: str
    name: str
    required_level: int
    student_level: int
    classification: str
    weight: float
    gap_ratio: float
    priority: float
    prerequisite_of: List[str] = field(default_factory=list)


def find_gaps(
    required: List[RequiredSkill],
    student_skills: Dict[str, StudentSkillState],
    prerequisites: Dict[str, List[str]],
    top_n: int = 12,
) -> Dict[str, object]:
    """Return gaps ordered by priority.

    priority = weight x missing_coverage x (1 + 0.5 x dependents_factor)

    dependents_factor rises when a gap is a prerequisite of another gap in the
    same role, because unblocking it makes later skills reachable.
    """
    readiness = compute_readiness("role", "role", required, student_skills)
    required_slugs = {item.slug for item in required}
    gaps: List[SkillGap] = []

    # Which required skills are blocked by a given skill?
    dependents: Dict[str, Set[str]] = {}
    for slug, prereqs in prerequisites.items():
        for prereq in prereqs:
            dependents.setdefault(prereq, set()).add(slug)

    for item in readiness.breakdown:
        if item.classification == "verified":
            continue
        required_level = max(item.required_level, 1)
        gap_ratio = 1 - (item.student_level / required_level)
        gap_ratio = min(max(gap_ratio, 0.0), 1.0)
        unlocks = sorted((dependents.get(item.slug) or set()) & required_slugs)
        dependents_factor = 0.5 * (len(unlocks) / max(len(required_slugs), 1))
        priority = item.weight * gap_ratio * (1 + dependents_factor)
        gaps.append(
            SkillGap(
                slug=item.slug,
                name=item.name,
                required_level=item.required_level,
                student_level=item.student_level,
                classification=item.classification,
                weight=item.weight,
                gap_ratio=round(gap_ratio, 3),
                priority=round(priority, 4),
                prerequisite_of=unlocks,
            )
        )

    gaps.sort(key=lambda gap: gap.priority, reverse=True)
    return {
        "readiness": readiness.readiness,
        "counts": readiness.counts,
        "gaps": gaps[:top_n],
        "total_gaps": len(gaps),
        "note": "Priority combines role weight, missing coverage and how many required skills a gap unlocks.",
    }
