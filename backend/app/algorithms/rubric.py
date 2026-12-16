"""Deterministic scoring helpers for short answers, scenarios and rubrics."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Dict, List, Sequence

from .text import keyword_set, normalize

MIN_WORDS = 15
GOOD_WORDS = 60
MAX_WORDS_FOR_FULL_MARK = 320


@dataclass
class AnswerScore:
    score: float  # 0..1
    max_score: float
    components: Dict[str, float] = field(default_factory=dict)
    notes: List[str] = field(default_factory=list)
    matched_terms: List[str] = field(default_factory=list)
    missing_terms: List[str] = field(default_factory=list)


def score_short_answer(answer: str, key_terms: Sequence[str], rubric_criteria: Sequence[str] | None = None) -> AnswerScore:
    """Score a free text answer without an LLM.

    Components: key term coverage (60%), length adequacy (20%), structure (20%).
    The result is deliberately conservative: a short answer cannot reach full
    marks even if it repeats every key term.
    """
    answer_norm = normalize(answer)
    words = answer_norm.split()
    word_count = len(words)
    answer_terms = keyword_set(answer)
    terms = [normalize(term) for term in key_terms if normalize(term)]
    matched = [term for term in terms if term in answer_norm]
    missing = [term for term in terms if term not in answer_norm]
    coverage = len(matched) / len(terms) if terms else (1.0 if word_count >= MIN_WORDS else 0.0)

    if word_count < MIN_WORDS:
        length = word_count / MIN_WORDS * 0.6
    elif word_count < GOOD_WORDS:
        length = 0.6 + (word_count - MIN_WORDS) / (GOOD_WORDS - MIN_WORDS) * 0.4
    else:
        length = 1.0 - max(0.0, min((word_count - MAX_WORDS_FOR_FULL_MARK) / 400.0, 0.25))

    structure = 0.0
    if len(re.split(r"[.!?]+", answer.strip())) >= 2:
        structure += 0.4
    if any(word in answer_terms for word in {"because", "therefore", "example", "compare", "however"}):
        structure += 0.3
    if re.search(r"\b(for example|for instance|e\.g\.)\b", answer_norm):
        structure += 0.3
    structure = min(structure, 1.0)

    score = 0.6 * coverage + 0.2 * min(length, 1.0) + 0.2 * structure
    notes: List[str] = []
    if word_count < MIN_WORDS:
        notes.append(f"The answer is short ({word_count} words). Add a concrete example.")
    if missing:
        notes.append("Missing key ideas: " + ", ".join(missing[:6]))
    if not notes:
        notes.append("The answer covers the expected key ideas.")

    return AnswerScore(
        score=round(score, 3),
        max_score=1.0,
        components={"term_coverage": round(coverage, 3), "length": round(min(length, 1.0), 3), "structure": round(structure, 3)},
        notes=notes,
        matched_terms=matched,
        missing_terms=missing,
    )


def score_rubric(criteria: Sequence[Dict[str, object]], awarded: Dict[str, float]) -> Dict[str, object]:
    """Aggregate rubric criteria.

    criteria: [{"id": "clarity", "max": 4, "label": "Clarity"}]
    awarded: {"clarity": 3}
    """
    total_max = 0.0
    total_awarded = 0.0
    detail = []
    for criterion in criteria:
        identifier = str(criterion.get("id"))
        maximum = float(criterion.get("max", 4))
        value = float(awarded.get(identifier, 0))
        value = max(0.0, min(value, maximum))
        total_max += maximum
        total_awarded += value
        detail.append({"id": identifier, "label": criterion.get("label", identifier), "awarded": value, "max": maximum})
    ratio = total_awarded / total_max if total_max else 0.0
    return {"ratio": round(ratio, 3), "awarded": total_awarded, "max": total_max, "detail": detail}


DEFAULT_PROJECT_RUBRIC = [
    {"id": "problem", "label": "Problem clarity", "max": 4},
    {"id": "implementation", "label": "Implementation depth", "max": 4},
    {"id": "evidence", "label": "Evidence and documentation", "max": 4},
    {"id": "quality", "label": "Code quality and testing", "max": 4},
]


def level_from_ratio(ratio: float) -> int:
    """Map a rubric ratio to a 0..4 competency level. A perfect rubric alone
    does not grant level 4; independent verification does that elsewhere."""
    if ratio <= 0.0:
        return 0
    if ratio < 0.4:
        return 1
    if ratio < 0.65:
        return 2
    if ratio < 0.9:
        return 3
    return 3
