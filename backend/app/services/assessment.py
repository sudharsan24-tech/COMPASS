"""Assessment delivery and deterministic evaluation."""

from __future__ import annotations

import datetime as dt
from typing import Dict, List, Optional, Tuple

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..algorithms.rubric import score_short_answer
from ..ai.ollama import client as llm
from ..db.models import (
    Assessment,
    AssessmentAttempt,
    AssessmentQuestion,
    Concept,
    StudentProfile,
)
from .competency import record_evidence


def serialize_assessment(assessment: Assessment, include_answers: bool = False) -> dict:
    questions = []
    for question in assessment.questions:
        row = {
            "id": question.id,
            "position": question.position,
            "prompt": question.prompt,
            "kind": question.kind,
            "options": question.options,
            "points": question.points,
            "skill_slugs": question.skill_slugs or [],
        }
        if include_answers:
            row["answer_key"] = question.answer_key
            row["rubric"] = question.rubric
            row["explanation"] = question.explanation
        questions.append(row)
    return {
        "id": assessment.id,
        "title": assessment.title,
        "kind": assessment.kind,
        "difficulty": assessment.difficulty,
        "concept": assessment.concept.name if assessment.concept else None,
        "concept_id": assessment.concept_id,
        "subject": assessment.subject.title if assessment.subject else None,
        "generated_by": assessment.generated_by,
        "time_limit_minutes": assessment.time_limit_minutes,
        "questions": questions,
    }


LEVEL_BANDS = [(0.9, 4), (0.75, 3), (0.6, 2), (0.35, 1)]


def _level_for(ratio: float) -> int:
    for threshold, level in LEVEL_BANDS:
        if ratio >= threshold:
            return level
    return 0


def _score_question(question: AssessmentQuestion, answer: str) -> Tuple[float, dict]:
    answer = (answer or "").strip()
    if not answer:
        return 0.0, {"reason": "No answer submitted"}
    if question.kind == "mcq":
        correct = (question.answer_key or "").strip().lower()
        chosen = answer.strip().lower()
        if chosen == correct:
            return 1.0, {"reason": "Correct option", "expected": correct}
        return 0.0, {"reason": "Incorrect option", "expected": correct}
    if question.kind == "coding":
        # Static checking only. No student code is executed in this process.
        required = (question.test_cases or {}).get("static_checks", []) if isinstance(question.test_cases, dict) else []
        missing = [token for token in required if token.lower() not in answer.lower()]
        ratio = 1 - (len(missing) / len(required)) if required else 0.0
        return round(ratio * 0.75, 3), {
            "reason": "Static checks only; a reviewer must confirm runtime behaviour.",
            "missing_markers": missing,
            "needs_review": True,
        }
    key_terms = [term.strip() for term in (question.answer_key or "").split(",") if term.strip()]
    scored = score_short_answer(answer, key_terms)
    return scored.score, {
        "reason": "; ".join(scored.notes),
        "components": scored.components,
        "matched_terms": scored.matched_terms,
        "missing_terms": scored.missing_terms,
    }


def submit_attempt(
    db: Session,
    student: StudentProfile,
    assessment: Assessment,
    answers: Dict[int, str],
) -> dict:
    attempt = (
        db.query(AssessmentAttempt)
        .filter(
            AssessmentAttempt.assessment_id == assessment.id,
            AssessmentAttempt.student_id == student.id,
            AssessmentAttempt.status == "in_progress",
        )
        .first()
    )
    if attempt is None:
        attempt = AssessmentAttempt(assessment_id=assessment.id, student_id=student.id, status="in_progress")
        db.add(attempt)
        db.flush()

    per_question: Dict[str, dict] = {}
    total_points = 0.0
    earned = 0.0
    skill_scores: Dict[str, List[float]] = {}
    needs_review = False

    for question in assessment.questions:
        answer = answers.get(question.id) or answers.get(str(question.id)) or ""
        ratio, detail = _score_question(question, answer)
        points = float(question.points or 1.0)
        total_points += points
        earned += ratio * points
        detail["score"] = round(ratio, 3)
        detail["points"] = points
        per_question[str(question.id)] = detail
        for slug in question.skill_slugs or []:
            skill_scores.setdefault(slug, []).append(ratio)
        if detail.get("needs_review"):
            needs_review = True

    score_ratio = earned / total_points if total_points else 0.0
    attempt.status = "reviewed" if needs_review else "submitted"
    attempt.answers = {str(key): value for key, value in answers.items()}
    attempt.per_question = per_question
    attempt.score = round(score_ratio * 100, 1)
    attempt.max_score = 100.0
    attempt.submitted_at = dt.datetime.now(dt.timezone.utc)
    attempt.feedback = _feedback(score_ratio, per_question)

    awarded = []
    for slug, ratios in skill_scores.items():
        mean = sum(ratios) / len(ratios)
        if mean < 0.6:
            continue
        level = _level_for(mean)
        evidence = record_evidence(
            db,
            student,
            skill_slug=slug,
            source_type="assessment",
            source_ref=f"{assessment.title} ({assessment.kind})",
            level=level,
            confidence=0.55 + 0.35 * mean,
            rubric={"per_question": per_question, "accuracy": round(mean, 3)},
            note=f"Assessment accuracy {mean * 100:.0f}%",
            verified=False,
        )
        if evidence is not None:
            awarded.append({"skill": slug, "level": level, "accuracy": round(mean, 3)})

    db.commit()
    return {
        "attempt_id": attempt.id,
        "score": attempt.score,
        "status": attempt.status,
        "per_question": per_question,
        "feedback": attempt.feedback,
        "awarded_skills": awarded,
        "needs_review": needs_review,
    }


def _feedback(ratio: float, per_question: Dict[str, dict]) -> str:
    if ratio >= 0.9:
        lead = "Strong result. "
    elif ratio >= 0.7:
        lead = "Good result with a few gaps. "
    elif ratio >= 0.5:
        lead = "Partly correct. Revise the weaker areas. "
    else:
        lead = "This needs revision before you rely on the skill. "
    weak = [key for key, value in per_question.items() if value["score"] < 0.6]
    if weak:
        lead += f"Review questions {', '.join(weak)} and try a focused practice set."
    return lead


async def generate_assessment(
    db: Session,
    *,
    concept: Concept,
    kind: str,
    difficulty: str,
    count: int = 4,
    author_id: Optional[int] = None,
) -> Assessment:
    """Generate candidate questions with Qwen3, validate them, and only store a
    validated set. If validation fails, raise so the caller can show an error."""
    from .skills import skill_map

    skill_names = ", ".join(list(skill_map(db).keys())[:40])
    prompt = (
        f"Create {count} {kind} questions about '{concept.name}' for a {difficulty} engineering student. "
        "Return JSON with keys: assessment_title (string) and questions (array). "
        "Each question object must have: prompt (string), kind (one of mcq, short, coding), "
        "options (array of 4 strings for mcq, otherwise empty array), "
        "answer_key (for mcq: the exact correct option text; for short: 5 comma separated key terms; "
        "for coding: empty string), skill_slugs (array of 1-2 slugs chosen only from this list: "
        f"{skill_names}), explanation (string)."
    )
    payload = await llm.generate_json(
        "You write assessment questions. Return only valid JSON. Never invent curriculum rules.", prompt
    )
    if not payload or not isinstance(payload.get("questions"), list):
        raise HTTPException(503, "The local model did not return a valid assessment. Try again.")

    valid = []
    known_skills = set(skill_map(db).keys())
    for raw in payload["questions"][:count]:
        if not isinstance(raw, dict) or not raw.get("prompt"):
            continue
        qkind = raw.get("kind") if raw.get("kind") in ("mcq", "short", "coding") else "short"
        options = raw.get("options") if isinstance(raw.get("options"), list) else []
        if qkind == "mcq" and len(options) < 2:
            qkind = "short"
        slugs = [slug for slug in (raw.get("skill_slugs") or []) if slug in known_skills][:2]
        valid.append(
            {
                "prompt": str(raw["prompt"])[:2000],
                "kind": qkind,
                "options": [str(option)[:300] for option in options][:4],
                "answer_key": str(raw.get("answer_key") or "")[:2000],
                "skill_slugs": slugs,
                "explanation": str(raw.get("explanation") or "")[:1000],
            }
        )
    if len(valid) < max(2, count // 2):
        raise HTTPException(503, "The generated assessment failed validation. Try again or use a curated quiz.")

    assessment = Assessment(
        title=str(payload.get("assessment_title") or f"Practice: {concept.name}")[:240],
        kind=kind,
        concept_id=concept.id,
        difficulty=difficulty,
        generated_by="qwen3",
        created_by=author_id,
        status="draft",
    )
    db.add(assessment)
    db.flush()
    for position, item in enumerate(valid, start=1):
        db.add(
            AssessmentQuestion(
                assessment_id=assessment.id,
                position=position,
                prompt=item["prompt"],
                kind=item["kind"],
                options=item["options"],
                answer_key=item["answer_key"],
                skill_slugs=item["skill_slugs"],
                explanation=item["explanation"],
                points=1.0,
            )
        )
    db.commit()
    db.refresh(assessment)
    return assessment
