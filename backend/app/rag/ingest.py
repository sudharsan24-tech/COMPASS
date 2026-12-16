"""Knowledge ingestion: documents, chunking, embeddings and storage."""

from __future__ import annotations

import hashlib
import logging
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, Iterable, List, Optional

from sqlalchemy.orm import Session

from ..ai.embeddings import service as embeddings
from ..db.models import KnowledgeChunk, KnowledgeDocument

logger = logging.getLogger("compass.rag.ingest")

CHUNK_SIZE = 900
CHUNK_OVERLAP = 180


@dataclass
class Chunk:
    content: str
    heading: str
    index: int


def chunk_markdown(text: str, size: int = CHUNK_SIZE, overlap: int = CHUNK_OVERLAP) -> List[Chunk]:
    """Semantic-ish chunking: split on headings, then paragraphs, then window."""
    sections: List[tuple[str, str]] = []
    heading = "Overview"
    buffer: List[str] = []
    for line in text.splitlines():
        if re.match(r"^#{1,3} ", line):
            if "\n".join(buffer).strip():
                sections.append((heading, "\n".join(buffer).strip()))
            heading = line.lstrip("#").strip()
            buffer = []
        else:
            buffer.append(line)
    if "\n".join(buffer).strip():
        sections.append((heading, "\n".join(buffer).strip()))

    chunks: List[Chunk] = []
    index = 0
    for heading, body in sections:
        if len(body) <= size:
            chunks.append(Chunk(content=body, heading=heading, index=index))
            index += 1
            continue
        paragraphs = [part.strip() for part in re.split(r"\n{2,}", body) if part.strip()]
        current = ""
        for paragraph in paragraphs:
            if len(current) + len(paragraph) + 2 <= size:
                current = f"{current}\n\n{paragraph}".strip()
            else:
                if current:
                    chunks.append(Chunk(content=current, heading=heading, index=index))
                    index += 1
                    tail = current[-overlap:] if overlap else ""
                    current = f"{tail}\n\n{paragraph}".strip()
                else:
                    for start in range(0, len(paragraph), size - overlap):
                        piece = paragraph[start : start + size]
                        chunks.append(Chunk(content=piece, heading=heading, index=index))
                        index += 1
                    current = ""
        if current:
            chunks.append(Chunk(content=current, heading=heading, index=index))
            index += 1
    return chunks


def ingest_text_document(
    db: Session,
    *,
    title: str,
    text: str,
    source_url: Optional[str] = None,
    source_type: str = "knowledge",
    licence: Optional[str] = None,
    version: str = "1",
    source_note: Optional[str] = None,
    concept_id: Optional[int] = None,
    subject_id: Optional[int] = None,
    role_slug: Optional[str] = None,
    replace: bool = True,
) -> KnowledgeDocument:
    checksum = hashlib.sha256(text.encode("utf-8")).hexdigest()
    existing = db.query(KnowledgeDocument).filter(KnowledgeDocument.title == title).first()
    if existing and existing.checksum == checksum:
        return existing
    if existing and replace:
        db.query(KnowledgeChunk).filter(KnowledgeChunk.document_id == existing.id).delete()
        document = existing
        document.checksum = checksum
        document.version = version
        document.source_type = source_type
        document.source_url = source_url
        document.licence = licence
        document.source_note = source_note
    else:
        document = KnowledgeDocument(
            title=title,
            source_url=source_url,
            source_type=source_type,
            licence=licence,
            version=version,
            source_note=source_note,
            checksum=checksum,
        )
        db.add(document)
    db.flush()

    chunks = chunk_markdown(text)
    vectors = embeddings.embed_many([f"{chunk.heading}. {chunk.content}" for chunk in chunks])
    for chunk, vector in zip(chunks, vectors):
        db.add(
            KnowledgeChunk(
                document_id=document.id,
                chunk_index=chunk.index,
                content=chunk.content,
                heading=chunk.heading,
                role_slug=role_slug,
                concept_id=concept_id,
                subject_id=subject_id,
                token_count=len(chunk.content.split()),
                embedding=vector,
                metadata_json={"source_title": title, "source_url": source_url, "source_type": source_type},
            )
        )
    db.flush()
    return document


def ingest_directory(db: Session, directory: Path) -> List[str]:
    """Ingest every Markdown file. The first heading becomes the title and a
    line of the form `Source: <url>` or `Licence: <text>` is read as metadata."""
    documents: List[str] = []
    if not directory.exists():
        return documents
    for path in sorted(directory.glob("**/*.md")):
        text = path.read_text(encoding="utf-8")
        title_match = re.search(r"^#\s+(.+)$", text, re.MULTILINE)
        title = title_match.group(1).strip() if title_match else path.stem.replace("_", " ").title()
        source_match = re.search(r"^Source:\s*(\S+)\s*$", text, re.MULTILINE)
        licence_match = re.search(r"^Licence:\s*(.+)$", text, re.MULTILINE)
        note_match = re.search(r"^Note:\s*(.+)$", text, re.MULTILINE)
        ingest_text_document(
            db,
            title=title,
            text=text,
            source_url=source_match.group(1) if source_match else None,
            licence=licence_match.group(1) if licence_match else None,
            source_type="knowledge",
            source_note=note_match.group(1) if note_match else None,
        )
        documents.append(title)
    return documents
