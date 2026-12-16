"""Unit tests for the deterministic algorithms."""

from __future__ import annotations

import datetime as dt

import pytest

from backend.app.ai.ollama import strip_reasoning
from backend.app.algorithms.dedupe import decide, fingerprint, should_deactivate
from backend.app.algorithms.eligibility import StudentFacts, evaluate
from backend.app.algorithms.gap import find_gaps
from backend.app.algorithms.graph import CycleError, build_roadmap, detect_cycles, topological_order
from backend.app.algorithms.matching import SkillRecord, build_index, match_skills
from backend.app.algorithms.ranking import OpportunityFacts, deadline_score, freshness_score, rank
from backend.app.algorithms.readiness import RequiredSkill, StudentSkillState, compute_readiness
from backend.app.algorithms.resume_quality import evaluate as evaluate_resume
from backend.app.algorithms.resume_quality import unsupported_claims
from backend.app.algorithms.rubric import level_from_ratio, score_rubric, score_short_answer


REQUIRED = [
    RequiredSkill("sql", "SQL", required_level=4, weight=1.0),
    RequiredSkill("python", "Python", required_level=3, weight=0.8),
    RequiredSkill("statistics", "Statistics", required_level=3, weight=0.6),
]


def test_readiness_is_weighted_coverage():
    states = {
        "sql": StudentSkillState("sql", level=4, status="verified", confidence=0.9),
        "python": StudentSkillState("python", level=3, status="assessed", confidence=0.8),
    }
    result = compute_readiness("data-analyst", "Data Analyst", REQUIRED, states)
    assert 0 < result.readiness < 100
    assert result.counts["verified"] == 2
    assert result.counts["unknown"] == 1  # statistics has no evidence
    assert result.breakdown[0].classification in {"verified", "partially_demonstrated", "missing", "unknown"}


def test_readiness_never_reaches_100_without_full_evidence():
    states = {
        "sql": StudentSkillState("sql", level=4, status="verified", confidence=1.0),
        "python": StudentSkillState("python", level=3, status="verified", confidence=1.0),
        "statistics": StudentSkillState("statistics", level=3, status="verified", confidence=1.0),
    }
    result = compute_readiness("data-analyst", "Data Analyst", REQUIRED, states)
    assert result.readiness == pytest.approx(100.0, abs=0.2)


def test_self_report_caps_coverage():
    states = {"sql": StudentSkillState("sql", level=4, status="self_reported", confidence=1.0)}
    result = compute_readiness("role", "Role", [REQUIRED[0]], states)
    assert result.readiness < 50


def test_missing_evidence_is_unknown_not_incompetent():
    result = compute_readiness("role", "Role", REQUIRED, {})
    assert result.counts["unknown"] == 3
    assert result.readiness == 0.0
    assert "not a probability" in result.note


def test_gap_priority_prefers_prerequisites():
    states = {"python": StudentSkillState("python", level=3, status="verified", confidence=1.0)}
    prereqs = {"sql": ["database-design"], "database-design": []}
    required = [
        RequiredSkill("sql", "SQL", 4, 1.0),
        RequiredSkill("database-design", "Database Design", 3, 0.5),
    ]
    result = find_gaps(required, states, prereqs)
    slugs = [gap.slug for gap in result["gaps"]]
    assert "database-design" in slugs
    assert result["gaps"][0].priority >= result["gaps"][-1].priority


def test_cycle_detection_and_topological_order():
    edges = [("a", "b"), ("b", "c"), ("c", "a")]
    cycles = detect_cycles(edges)
    assert cycles
    with pytest.raises(CycleError):
        topological_order(["a", "b", "c"], {"b": ["a"], "c": ["b"], "a": ["c"]})


def test_topological_order_respects_prerequisites():
    order = topological_order(["c", "b", "a"], {"b": ["a"], "c": ["b"]})
    assert order.index("a") < order.index("b") < order.index("c")


def test_roadmap_marks_blocked_and_completed():
    required = {
        "a": {"name": "A", "weight": 1.0, "required_level": 3, "coverage": 1.0},
        "b": {"name": "B", "weight": 1.0, "required_level": 3, "coverage": 0.0},
        "c": {"name": "C", "weight": 1.0, "required_level": 3, "coverage": 0.0},
    }
    prereqs = {"b": ["a"], "c": ["b"]}
    roadmap = build_roadmap(required, prereqs, {"a": ["b"], "b": ["c"]}, {"a": 3})
    statuses = {node.slug: node.status for node in roadmap["nodes"]}
    assert statuses["a"] == "completed"
    assert statuses["b"] == "recommended"
    assert statuses["c"] == "blocked"
    assert roadmap["next"][0] == "b"


def test_eligibility_rules():
    student = StudentFacts(department_code="CSE", cgpa=8.2, backlogs=0, graduation_year=2027)
    ok = evaluate(student, eligible_departments=["CSE"], min_cgpa=7.0, max_backlogs=0, graduation_year=2027)
    assert ok.status == "eligible"
    failed = evaluate(student, min_cgpa=9.0)
    assert failed.status == "not_eligible"
    unknown = evaluate(StudentFacts(), min_cgpa=7.0)
    assert unknown.status == "unknown"
    expired = evaluate(student, deadline=dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=1))
    assert expired.status == "not_eligible"


def test_ranking_orders_by_tier_then_score():
    now = dt.datetime.now(dt.timezone.utc)
    facts = [
        OpportunityFacts(1, "A", "X", "not_eligible", required_coverage=1.0, posted_at=now),
        OpportunityFacts(2, "B", "Y", "eligible", required_coverage=0.2, posted_at=now),
        OpportunityFacts(3, "C", "Z", "eligible", required_coverage=0.9, posted_at=now),
    ]
    ranked = rank(facts, now)
    assert ranked[0]["opportunity_id"] == 3
    assert ranked[-1]["opportunity_id"] == 1


def test_freshness_and_deadline_scores_are_bounded():
    now = dt.datetime.now(dt.timezone.utc)
    assert 0 <= freshness_score(now - dt.timedelta(days=400), now) <= 1
    assert deadline_score(now - dt.timedelta(days=1), now) == 0.0
    assert deadline_score(now + dt.timedelta(days=2), now) == 1.0


def test_skill_matching_prefers_canonical_and_avoids_substring_traps():
    index = build_index(
        [
            SkillRecord("sql", "SQL", ["postgresql"]),
            SkillRecord("machine-learning", "Machine Learning", ["ml"]),
            SkillRecord("html-css", "HTML and CSS", ["html"]),
        ]
    )
    hits = match_skills("I write SQL and build HTML pages, and I studied machine learning.", index)
    slugs = {hit.slug for hit in hits}
    assert "sql" in slugs and "html-css" in slugs and "machine-learning" in slugs
    # "html" must not match the "ml" alias of machine learning.
    ml_hit = next(hit for hit in hits if hit.slug == "machine-learning")
    assert ml_hit.method != "token"


def test_short_answer_scoring_is_conservative():
    weak = score_short_answer("sql", ["join", "null"])
    strong = score_short_answer(
        "A left join keeps every row and fills missing values with null. For example, "
        "COUNT(*) counts rows while COUNT(column) ignores null values, therefore you must choose carefully.",
        ["join", "null", "count"],
    )
    assert weak.score < strong.score
    assert strong.score <= 1.0


def test_rubric_and_level_mapping():
    scored = score_rubric(
        [{"id": "a", "max": 4}, {"id": "b", "max": 4}], {"a": 4, "b": 3}
    )
    assert scored["ratio"] == pytest.approx(0.875)
    assert level_from_ratio(0.95) == 3  # a rubric alone never grants level 4
    assert level_from_ratio(0.0) == 0


def test_resume_quality_flags_missing_sections():
    check = evaluate_resume({"summary": "short"})
    assert check.ats_score < 50
    assert check.issues


def test_unsupported_claims_ignores_normal_capitalisation():
    assert unsupported_claims("Database Design is my strongest area.", ["database design"]) == []
    assert "Kubernetes" in unsupported_claims("I deployed Kubernetes clusters.", ["docker"])


def test_dedupe_fingerprint_and_decisions():
    assert fingerprint("Stripe", "Senior Engineer", "Remote") == fingerprint("stripe", "Engineer", "remote")
    assert decide(None, {"title": "x"}).action == "created"
    assert decide({"title": "x"}, {"title": "x"}).action == "unchanged"
    assert decide({"title": "x"}, {"title": "y"}).action == "updated"
    now = dt.datetime.now(dt.timezone.utc)
    assert should_deactivate(now - dt.timedelta(hours=30), now) is True
    assert should_deactivate(now - dt.timedelta(hours=2), now) is False


def test_strip_reasoning_removes_untagged_planning():
    raw = (
        "We are given a question about SQL. The student context says semester 5.\n\n"
        "I must cite [S1] and avoid jargon.\n\n"
        "SQL is a language for querying relational data [S1]. Analysts use it to answer business questions."
    )
    cleaned = strip_reasoning(raw)
    assert "We are given" not in cleaned
    assert "I must cite" not in cleaned
    assert cleaned.startswith("SQL is a language")


def test_strip_reasoning_handles_stray_closing_tag():
    raw = "Let me plan the answer.\n</think>\n\nSQL joins combine tables on a key [S1]."
    cleaned = strip_reasoning(raw)
    assert "Let me plan" not in cleaned
    assert "SQL joins" in cleaned


def test_strip_reasoning_keeps_a_legitimate_answer():
    raw = "A hash table gives expected constant time lookup. Use it when ordering does not matter."
    assert strip_reasoning(raw) == raw
