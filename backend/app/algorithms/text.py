"""Text normalisation helpers shared by all algorithms."""

from __future__ import annotations

import re
import unicodedata
from typing import Iterable, List, Set

STOPWORDS: Set[str] = {
    "a", "an", "the", "and", "or", "of", "to", "in", "on", "for", "with", "by",
    "is", "are", "was", "were", "be", "as", "at", "from", "that", "this", "it",
    "its", "using", "use", "used", "you", "your", "we", "our", "will", "can",
}

TOKEN_RE = re.compile(r"[a-z0-9+#.]+")


def normalize(text: str) -> str:
    """Lowercase, strip accents and collapse whitespace."""
    if not text:
        return ""
    decomposed = unicodedata.normalize("NFKD", text)
    ascii_text = "".join(char for char in decomposed if not unicodedata.combining(char))
    return re.sub(r"\s+", " ", ascii_text.lower()).strip()


def tokens(text: str, keep_stopwords: bool = False) -> List[str]:
    found = TOKEN_RE.findall(normalize(text))
    if keep_stopwords:
        return found
    return [token for token in found if token not in STOPWORDS]


def keyword_set(text: str) -> Set[str]:
    return set(tokens(text))


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", normalize(text)).strip("-")


def bm25_lite_scores(query: str, documents: Iterable[str]) -> List[float]:
    """Cheap lexical score: query term overlap weighted by inverse document
    frequency, with a bonus for exact phrase presence. Used as the lexical half
    of hybrid retrieval; not a full BM25 implementation."""
    import math

    query_terms = keyword_set(query)
    docs = [keyword_set(document) for document in documents]
    if not query_terms or not docs:
        return [0.0 for _ in docs]
    doc_freq = {term: sum(1 for doc in docs if term in doc) for term in query_terms}
    total = len(docs)
    scores: List[float] = []
    for index, doc_terms in enumerate(docs):
        score = 0.0
        for term in query_terms:
            if term in doc_terms:
                weight = math.log((total + 1) / (doc_freq[term] + 0.5))
                score += max(weight, 0.1)
        scores.append(score)
    return scores
