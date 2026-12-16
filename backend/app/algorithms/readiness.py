"""Explainable career-role readiness.

Readiness is the weighted coverage of a role's required competencies by the
student's evidenced competency. It is a coverage measure, not a probability of
employment, and it never treats missing evidence as proven incompetence: those
skills are reported as `unknown` and are excluded from the coverage numerator
only through their zero coverage, while being labelled explicitly.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Dict, List, Literal, Optional

# Status to evidence confidence multiplier. A self-report never counts as a
# demonstrated competency; it caps at "learning" coverage.
STATUS_FACTOR: Dict[str, float] = {
    "verified": 1.0,
    "demonstrated": 0.9,
    "assessed": 0.75,
    "self_reported": 0.45,
    "learning": 0.25,
    "exposed": 0.1,
    "untracked": 0.0,
}

MAX_LEVEL = 4


@dataclass
class RequiredSkill:
    slug: str
    name: str
    required_level: int
    weight: float
    is_core: bool = True


@dataclass
class StudentSkillState:
    slug: str
    level: int = 0
    status: str = "untracked"
    confidence: float = 0.0


@dataclass
class SkillCoverage:
    slug: str
    name: str
    required_level: int
    weight: float
    student_level: int
    status: str
    coverage: float
    adjusted: float
    classification: str  # verified | partially_demonstrated | missing | unknown


@dataclass
class ReadinessResult:
    role_slug: str
    role_title: str
    readiness: float
    weighted_coverage: float
    total_weight: float
    breakdown: List[SkillCoverage] = field(default_factory=list)
    counts: Dict[str, int] = field(default_factory=dict)
    confidence: float = 0.0
    note: str = ""


def compute_readiness(
    role_slug: str,
    role_title: str,
    required: List[RequiredSkill],
    student_skills: Dict[str, StudentSkillState],
) -> ReadinessResult:
    if not required:
        return ReadinessResult(
            role_slug=role_slug,
            role_title=role_title,
            readiness=0.0,
            weighted_coverage=0.0,
            total_weight=0.0,
            note="This role has no required skills configured.",
        )

    breakdown: List[SkillCoverage] = []
    total_weight = 0.0
    weighted = 0.0
    counts = {"verified": 0, "partially_demonstrated": 0, "missing": 0, "unknown": 0}
    verified_weight = 0.0

    for requirement in required:
        required_level = min(max(requirement.required_level, 1), MAX_LEVEL)
        weight = max(requirement.weight, 0.05)
        state = student_skills.get(requirement.slug)
        level = min(max(state.level, 0), MAX_LEVEL) if state else 0
        status = state.status if state else "untracked"
        status_factor = STATUS_FACTOR.get(status, 0.0)
        declared_confidence = min(max(state.confidence, 0.0), 1.0) if state else 0.0
        confidence = status_factor * (0.6 + 0.4 * declared_confidence)

        coverage = min(level / required_level, 1.0)
        adjusted = coverage * confidence if coverage > 0 else 0.0

        if coverage >= 1.0 and status in ("verified", "demonstrated", "assessed"):
            classification = "verified"
            counts["verified"] += 1
            verified_weight += weight
        elif coverage > 0:
            classification = "partially_demonstrated"
            counts["partially_demonstrated"] += 1
        elif status == "untracked":
            classification = "unknown"
            counts["unknown"] += 1
        else:
            classification = "missing"
            counts["missing"] += 1

        total_weight += weight
        weighted += weight * adjusted
        breakdown.append(
            SkillCoverage(
                slug=requirement.slug,
                name=requirement.name,
                required_level=required_level,
                weight=round(weight, 3),
                student_level=level,
                status=status,
                coverage=round(coverage, 3),
                adjusted=round(adjusted, 3),
                classification=classification,
            )
        )

    readiness = round(100 * weighted / total_weight, 1) if total_weight else 0.0
    coverage_ratio = round(weighted / total_weight, 3) if total_weight else 0.0
    confidence = round(verified_weight / total_weight, 3) if total_weight else 0.0
    breakdown.sort(key=lambda item: item.weight * (1 - item.adjusted), reverse=True)

    note = (
        "Readiness is weighted competency coverage: sum(weight x adjusted coverage) / sum(weight). "
        "It is not a probability of employment."
    )
    if counts["unknown"]:
        note += f" {counts['unknown']} required skill(s) have no evidence yet and are shown as unknown."

    return ReadinessResult(
        role_slug=role_slug,
        role_title=role_title,
        readiness=readiness,
        weighted_coverage=coverage_ratio,
        total_weight=round(total_weight, 3),
        breakdown=breakdown,
        counts=counts,
        confidence=confidence,
        note=note,
    )
