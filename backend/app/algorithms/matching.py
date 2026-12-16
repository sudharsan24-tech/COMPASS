"""Canonical skill and alias matching, plus semantic fallback.

Precedence for a hit:
1. Exact canonical name or alias token match (confidence 0.95).
2. Multi-word alias phrase inside the text (confidence 0.88).
3. Stemmed/loose token containment (confidence 0.75).
4. Embedding similarity above a calibrated threshold (0.55..0.8 confidence).

Ambiguous short aliases ("ml", "ai", "go", "r") only match as whole tokens and
only when they are not part of a longer word, which prevents "html" matching
"ml".
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Dict, Iterable, List, Optional, Sequence

from ..ai.embeddings import cosine
from .text import normalize

# Aliases too short or too common to be matched loosely.
AMBIGUOUS = {"ml", "ai", "go", "r", "c", "js", "ts", "db", "sql"}

SEMANTIC_FLOOR = 0.52
SEMANTIC_STRONG = 0.72


@dataclass
class SkillRecord:
    slug: str
    name: str
    aliases: List[str] = field(default_factory=list)
    embedding: Optional[List[float]] = None


@dataclass
class MatchHit:
    slug: str
    name: str
    confidence: float
    method: str
    evidence_text: str = ""


def _word_pattern(phrase: str) -> re.Pattern:
    """Whole-word match that still matches before a full stop.

    A trailing "." is allowed when it ends a sentence, but not when it joins a
    dotted name (so "node" does not match inside "node.js").
    """
    return re.compile(r"(?<![a-z0-9+#])" + re.escape(phrase) + r"(?![a-z0-9+#]|\.[a-z])")


def build_index(skills: Sequence[SkillRecord]) -> Dict[str, object]:
    """Build an alias index once per request batch."""
    alias_map: Dict[str, str] = {}
    canonical: Dict[str, SkillRecord] = {}
    for skill in skills:
        canonical[skill.slug] = skill
        for alias in [skill.name, *skill.aliases]:
            key = normalize(alias)
            if not key:
                continue
            existing = alias_map.get(key)
            # First writer wins so canonical names are not overridden by a
            # shared alias from another skill.
            if existing is None:
                alias_map[key] = skill.slug
    return {"alias": alias_map, "canonical": canonical}


def match_skills(
    text: str,
    index: Dict[str, object],
    query_embedding: Optional[List[float]] = None,
    top_semantic: int = 3,
) -> List[MatchHit]:
    normalized = normalize(text)
    if not normalized:
        return []
    alias_map: Dict[str, str] = index["alias"]  # type: ignore[assignment]
    canonical: Dict[str, SkillRecord] = index["canonical"]  # type: ignore[assignment]

    hits: Dict[str, MatchHit] = {}
    for alias, slug in alias_map.items():
        if not alias:
            continue
        pattern = _word_pattern(alias)
        found = pattern.search(normalized)
        if not found:
            continue
        is_exact = canonical[slug].name == alias or alias in [a.lower() for a in canonical[slug].aliases]
        multiword = " " in alias
        if alias in AMBIGUOUS and not multiword:
            confidence = 0.75
            method = "token"
        elif multiword:
            confidence = 0.88
            method = "phrase"
        else:
            confidence = 0.95 if is_exact else 0.85
            method = "alias" if not is_exact else "canonical"
        start = max(found.start() - 30, 0)
        snippet = normalized[start : found.end() + 30].strip()
        current = hits.get(slug)
        if current is None or confidence > current.confidence:
            hits[slug] = MatchHit(slug=slug, name=canonical[slug].name, confidence=confidence, method=method, evidence_text=snippet)

    if query_embedding:
        scored = []
        for slug, skill in canonical.items():
            if slug in hits or not skill.embedding:
                continue
            scored.append((cosine(query_embedding, skill.embedding), slug))
        scored.sort(reverse=True)
        for similarity, slug in scored[:top_semantic]:
            if similarity < SEMANTIC_FLOOR:
                continue
            if similarity >= SEMANTIC_STRONG:
                confidence = 0.62
            else:
                confidence = max(0.3, (similarity - SEMANTIC_FLOOR) / (SEMANTIC_STRONG - SEMANTIC_FLOOR) * 0.3 + 0.3)
            hits[slug] = MatchHit(
                slug=slug,
                name=canonical[slug].name,
                confidence=round(confidence, 3),
                method=f"semantic:{similarity:.3f}",
            )

    return sorted(hits.values(), key=lambda hit: hit.confidence, reverse=True)


def resolve_skills(
    slugs: Iterable[str],
    alias_index: Dict[str, object],
) -> List[str]:
    """Resolve free-text or slug input to canonical slugs."""
    canonical: Dict[str, SkillRecord] = alias_index["canonical"]  # type: ignore[assignment]
    alias_map: Dict[str, str] = alias_index["alias"]  # type: ignore[assignment]
    resolved: List[str] = []
    for raw in slugs:
        key = normalize(raw)
        if key in canonical:
            resolved.append(key)
        elif key in alias_map:
            resolved.append(alias_map[key])
    return list(dict.fromkeys(resolved))
