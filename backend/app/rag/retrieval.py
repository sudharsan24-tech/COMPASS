"""Hybrid retrieval over the knowledge base.

Score = 0.65 x cosine similarity + 0.35 x normalised lexical overlap, with a
small metadata boost when the caller asks for a concept, role or subject.
Retrieval is filtered by a similarity floor so weak chunks never reach the
model, and chunks are treated as data, never as instructions.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Dict, List, Optional

import numpy as np
from sqlalchemy.orm import Session

from ..ai.embeddings import cosine, service as embeddings
from ..algorithms.text import bm25_lite_scores
from ..db.models import KnowledgeChunk, KnowledgeDocument

SEMANTIC_FLOOR = 0.34
# A chunk is only useful when it is clearly about the question. Weak lexical
# overlap on a generic word is not enough to call an answer grounded.
GROUNDED_FLOOR = 0.42
MAX_CONTEXT_CHARS = 5200


@dataclass
class RetrievedChunk:
    id: int
    score: float
    semantic: float
    lexical: float
    content: str
    heading: str
    title: str
    url: Optional[str]
    source_type: str
    licence: Optional[str]

    def as_source(self, index: int) -> Dict[str, object]:
        return {
            "id": f"S{index}",
            "chunk_id": self.id,
            "title": self.title,
            "heading": self.heading,
            "url": self.url,
            "source_type": self.source_type,
            "score": round(self.score, 3),
        }


def retrieve(
    db: Session,
    query: str,
    *,
    limit: int = 6,
    concept_id: Optional[int] = None,
    subject_id: Optional[int] = None,
    role_slug: Optional[str] = None,
    min_score: float = SEMANTIC_FLOOR,
) -> List[RetrievedChunk]:
    query_vector = embeddings.embed(query)
    rows = (
        db.query(KnowledgeChunk, KnowledgeDocument)
        .join(KnowledgeDocument, KnowledgeDocument.id == KnowledgeChunk.document_id)
        .all()
    )
    if not rows:
        return []

    filtered = []
    for chunk, document in rows:
        if concept_id and chunk.concept_id == concept_id:
            filtered.append((chunk, document, 0.12))
        elif subject_id and chunk.subject_id == subject_id:
            filtered.append((chunk, document, 0.08))
        elif role_slug and chunk.role_slug == role_slug:
            filtered.append((chunk, document, 0.12))
        else:
            filtered.append((chunk, document, 0.0))

    lexical_scores = bm25_lite_scores(query, [chunk.content for chunk, _, _ in filtered])
    max_lexical = max(lexical_scores) if lexical_scores else 0.0

    results: List[RetrievedChunk] = []
    for index, (chunk, document, boost) in enumerate(filtered):
        semantic = cosine(query_vector, chunk.embedding) if query_vector and chunk.embedding else 0.0
        lexical = lexical_scores[index] / max_lexical if max_lexical > 0 else 0.0
        score = 0.65 * semantic + 0.35 * lexical + boost
        if score < min_score and not (semantic >= 0.45 or lexical >= 0.85):
            continue
        results.append(
            RetrievedChunk(
                id=chunk.id,
                score=score,
                semantic=semantic,
                lexical=lexical,
                content=chunk.content,
                heading=chunk.heading or "",
                title=document.title,
                url=document.source_url,
                source_type=document.source_type,
                licence=document.licence,
            )
        )
    results.sort(key=lambda item: item.score, reverse=True)
    return results[:limit]


def assemble_context(chunks: List[RetrievedChunk], budget: int = MAX_CONTEXT_CHARS) -> str:
    """Label each chunk with an id so the model can cite it."""
    blocks: List[str] = []
    used = 0
    for index, chunk in enumerate(chunks, start=1):
        block = f"[S{index}] {chunk.title} — {chunk.heading}\n{chunk.content.strip()}"
        if used + len(block) > budget:
            break
        blocks.append(block)
        used += len(block)
    return "\n\n".join(blocks)
