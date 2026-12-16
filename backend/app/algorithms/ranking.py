"""Opportunity relevance ranking.

Mandatory eligibility is evaluated first and is not blended into the score.
Within an eligibility class, relevance combines competency coverage, role
relevance, semantic similarity, freshness and deadline proximity.
"""

from __future__ import annotations

import datetime as dt
from dataclasses import dataclass, field
from typing import Dict, List, Optional

WEIGHTS = {
    "coverage": 0.40,
    "role_relevance": 0.22,
    "semantic": 0.18,
    "freshness": 0.12,
    "deadline": 0.08,
}


@dataclass
class OpportunityFacts:
    id: int
    title: str
    company: str
    eligibility: str  # eligible | potential | unknown | not_eligible
    missing_skills: List[str] = field(default_factory=list)
    required_coverage: float = 0.0
    role_relevance: float = 0.0
    semantic: float = 0.0
    posted_at: Optional[dt.datetime] = None
    deadline: Optional[dt.datetime] = None


def freshness_score(posted_at: Optional[dt.datetime], now: Optional[dt.datetime] = None) -> float:
    if posted_at is None:
        return 0.35
    now = now or dt.datetime.now(dt.timezone.utc)
    posted = posted_at if posted_at.tzinfo else posted_at.replace(tzinfo=dt.timezone.utc)
    age_days = max((now - posted).total_seconds() / 86400.0, 0.0)
    # Half-life of 21 days, floor at 0.
    return max(0.0, 0.5 ** (age_days / 21.0))


def deadline_score(deadline: Optional[dt.datetime], now: Optional[dt.datetime] = None) -> float:
    if deadline is None:
        return 0.35
    now = now or dt.datetime.now(dt.timezone.utc)
    due = deadline if deadline.tzinfo else deadline.replace(tzinfo=dt.timezone.utc)
    days_left = (due - now).total_seconds() / 86400.0
    if days_left < 0:
        return 0.0
    if days_left <= 3:
        return 1.0
    if days_left <= 14:
        return 0.8
    if days_left <= 45:
        return 0.55
    return 0.35


def rank(facts: List[OpportunityFacts], now: Optional[dt.datetime] = None) -> List[Dict[str, object]]:
    tiers = {"eligible": 0, "potential": 1, "unknown": 2, "not_eligible": 3}
    output: List[Dict[str, object]] = []
    for item in facts:
        components = {
            "coverage": round(min(max(item.required_coverage, 0.0), 1.0), 3),
            "role_relevance": round(min(max(item.role_relevance, 0.0), 1.0), 3),
            "semantic": round(min(max(item.semantic, 0.0), 1.0), 3),
            "freshness": round(freshness_score(item.posted_at, now), 3),
            "deadline": round(deadline_score(item.deadline, now), 3),
        }
        score = sum(components[key] * WEIGHTS[key] for key in WEIGHTS)
        if item.eligibility == "not_eligible":
            score *= 0.25
        output.append(
            {
                "opportunity_id": item.id,
                "title": item.title,
                "company": item.company,
                "eligibility": item.eligibility,
                "missing_skills": item.missing_skills,
                "score": round(score * 100, 1),
                "components": components,
                "tier": tiers.get(item.eligibility, 3),
            }
        )
    output.sort(key=lambda row: (row["tier"], -float(row["score"])))
    return output
