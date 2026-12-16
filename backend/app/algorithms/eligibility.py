"""Deterministic eligibility rules for opportunities.

Three outcomes only: eligible, not_eligible, unknown. Unknown means the source
does not publish the data needed to decide, so the product must not pretend to
know. No LLM participates in this decision.
"""

from __future__ import annotations

import datetime as dt
from dataclasses import dataclass, field
from typing import Dict, List, Optional


@dataclass
class StudentFacts:
    department_code: Optional[str] = None
    cgpa: Optional[float] = None
    backlogs: Optional[int] = None
    graduation_year: Optional[int] = None
    skills: Dict[str, float] = field(default_factory=dict)  # slug -> coverage 0..1


@dataclass
class EligibilityResult:
    status: str  # eligible | not_eligible | unknown
    reasons: List[str] = field(default_factory=list)
    failed: List[str] = field(default_factory=list)
    missing_skills: List[str] = field(default_factory=list)
    checked_at: dt.datetime = field(default_factory=lambda: dt.datetime.now(dt.timezone.utc))


def evaluate(
    student: StudentFacts,
    *,
    eligible_departments: Optional[List[str]] = None,
    min_cgpa: Optional[float] = None,
    max_backlogs: Optional[int] = None,
    graduation_year: Optional[int] = None,
    deadline: Optional[dt.datetime] = None,
    required_skills: Optional[List[str]] = None,
    skill_floor: float = 0.85,
) -> EligibilityResult:
    result = EligibilityResult(status="eligible")
    unknown: List[str] = []

    if deadline:
        deadline_aware = deadline if deadline.tzinfo else deadline.replace(tzinfo=dt.timezone.utc)
        if deadline_aware < dt.datetime.now(dt.timezone.utc):
            result.status = "not_eligible"
            result.failed.append("The application deadline has passed")
            result.reasons.append("Deadline passed")

    if eligible_departments:
        if not student.department_code:
            unknown.append("Your department is not set")
        elif student.department_code.upper() not in {code.upper() for code in eligible_departments}:
            result.status = "not_eligible"
            result.failed.append(f"Open to departments: {', '.join(eligible_departments)}")
            result.reasons.append("Department does not match")
        else:
            result.reasons.append("Department matches")

    if min_cgpa is not None:
        if student.cgpa is None:
            unknown.append("CGPA is not recorded")
        elif student.cgpa + 1e-9 < min_cgpa:
            result.status = "not_eligible"
            result.failed.append(f"Minimum CGPA {min_cgpa} is not met")
        else:
            result.reasons.append("CGPA meets the minimum")

    if max_backlogs is not None:
        if student.backlogs is None:
            unknown.append("Backlog count is not recorded")
        elif student.backlogs > max_backlogs:
            result.status = "not_eligible"
            result.failed.append(f"Maximum {max_backlogs} backlog(s) allowed")
        else:
            result.reasons.append("Backlog requirement met")

    if graduation_year is not None:
        if student.graduation_year is None:
            unknown.append("Graduation year is not recorded")
        elif student.graduation_year != graduation_year:
            result.status = "not_eligible"
            result.failed.append(f"Open to the {graduation_year} graduating batch")
        else:
            result.reasons.append("Graduation year matches")

    for slug in required_skills or []:
        coverage = student.skills.get(slug, 0.0)
        if coverage < skill_floor:
            result.missing_skills.append(slug)

    if result.status == "not_eligible":
        return result
    if unknown:
        result.status = "unknown"
        result.reasons.extend(unknown)
    return result
