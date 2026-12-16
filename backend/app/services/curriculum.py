"""Curriculum ingestion, concept embedding and concept-to-skill mapping."""

from __future__ import annotations

import datetime as dt
import json
import logging
import re
from pathlib import Path
from typing import Dict, List, Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..ai.embeddings import cosine, service as embeddings
from ..db.models import (
    Concept,
    ConceptPrerequisite,
    ConceptSkill,
    CurriculumDocument,
    Department,
    Regulation,
    Skill,
    Subject,
    Unit,
)

logger = logging.getLogger("compass.curriculum")

UNIT_RE = re.compile(r"^\s*UNIT\s+([IVX]+|\d+)\s*[:\-–]?\s*(.*)$", re.IGNORECASE)
CONCEPT_LINE_RE = re.compile(r"^\s*(?:[-•*]|\d+[.)])\s+(.+)$")


def import_structured(db: Session, payload: dict, *, source_note: str, document: Optional[CurriculumDocument] = None) -> Subject:
    """Import one subject from validated structured data (JSON).

    Structured import is the only path that writes `verification_status =
    faculty_reviewed`, because a human prepared the payload.
    """
    department = db.query(Department).filter(Department.code == payload["department_code"]).first()
    if department is None:
        raise HTTPException(422, f"Unknown department code {payload['department_code']}")
    regulation = (
        db.query(Regulation)
        .filter(Regulation.department_id == department.id, Regulation.code == payload["regulation"])
        .first()
    )
    if regulation is None:
        regulation = Regulation(department_id=department.id, code=payload["regulation"], year=int(payload["regulation"][:4]))
        db.add(regulation)
        db.flush()

    subject = (
        db.query(Subject)
        .filter(
            Subject.department_id == department.id,
            Subject.regulation_id == regulation.id,
            Subject.semester == payload["semester"],
            Subject.code == payload["code"],
        )
        .first()
    )
    if subject is None:
        subject = Subject(
            department_id=department.id,
            regulation_id=regulation.id,
            semester=payload["semester"],
            code=payload["code"],
        )
        db.add(subject)
    subject.title = payload["title"]
    subject.credits = payload.get("credits")
    subject.description = payload.get("description")
    subject.learning_outcomes = payload.get("learning_outcomes", [])
    subject.document_id = document.id if document else None
    subject.verification_status = payload.get("verification_status", "faculty_reviewed")
    subject.source_ref = source_note
    db.flush()

    for unit_payload in payload.get("units", []):
        unit = (
            db.query(Unit)
            .filter(Unit.subject_id == subject.id, Unit.number == unit_payload["number"])
            .first()
        )
        if unit is None:
            unit = Unit(subject_id=subject.id, number=unit_payload["number"])
            db.add(unit)
        unit.title = unit_payload["title"]
        unit.hours = unit_payload.get("hours")
        db.flush()
        for index, concept_payload in enumerate(unit_payload.get("concepts", []), start=1):
            if isinstance(concept_payload, str):
                concept_payload = {"name": concept_payload}
            concept = (
                db.query(Concept)
                .filter(Concept.unit_id == unit.id, Concept.normalized_name == concept_payload["name"].lower())
                .first()
            )
            if concept is None:
                concept = Concept(unit_id=unit.id, normalized_name=concept_payload["name"].lower())
                db.add(concept)
            concept.name = concept_payload["name"]
            concept.description = concept_payload.get("description")
            concept.learning_outcome = concept_payload.get("outcome")
            concept.source_ref = f"{source_note} · Unit {unit.number}"
            concept.industry_note = concept_payload.get("industry_note")
    db.commit()
    db.refresh(subject)
    return subject


def embed_subject(db: Session, subject: Subject, link_skills: bool = True) -> Dict[str, int]:
    concepts = (
        db.query(Concept).join(Unit, Unit.id == Concept.unit_id).filter(Unit.subject_id == subject.id).all()
    )
    if not concepts:
        return {"concepts": 0, "linked": 0}
    texts = [f"{concept.name}. {concept.description or ''}" for concept in concepts]
    vectors = embeddings.embed_many(texts)
    linked = 0
    if link_skills:
        skills = db.query(Skill).all()
        skill_vectors = [(skill, skill.embedding) for skill in skills if skill.embedding]
    for concept, vector in zip(concepts, vectors):
        concept.embedding = vector
        if not link_skills or not vector:
            continue
        for skill, skill_vector in skill_vectors:
            similarity = cosine(vector, skill_vector)
            if similarity < 0.58:
                continue
            existing = (
                db.query(ConceptSkill)
                .filter(ConceptSkill.concept_id == concept.id, ConceptSkill.skill_id == skill.id)
                .first()
            )
            if existing:
                existing.strength = max(existing.strength or 0, round(similarity, 3))
                existing.method = "semantic"
            else:
                db.add(
                    ConceptSkill(
                        concept_id=concept.id,
                        skill_id=skill.id,
                        strength=round(similarity, 3),
                        method="semantic",
                    )
                )
                linked += 1
    db.commit()
    return {"concepts": len(concepts), "linked": linked}


def parse_pdf_curriculum(text: str) -> List[dict]:
    """Heuristic parse for review only.

    Finds UNIT headings and bullet lines under them. The output is always
    created with `unverified` status: a faculty member must confirm names,
    codes and concept boundaries before students see it as official.
    """
    units: List[dict] = []
    current: Optional[dict] = None
    for raw_line in text.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        match = UNIT_RE.match(line)
        if match:
            current = {"number_label": match.group(1), "title": match.group(2)[:200], "concepts": []}
            units.append(current)
            continue
        concept_match = CONCEPT_LINE_RE.match(line)
        if concept_match and current is not None and len(concept_match.group(1)) < 200:
            name = re.sub(r"\s+", " ", concept_match.group(1)).strip(" .;")
            if len(name) > 3:
                current["concepts"].append({"name": name})
    # Assign numeric numbers where the label is a Roman numeral or digit.
    roman = {"I": 1, "II": 2, "III": 3, "IV": 4, "V": 5, "VI": 6}
    for index, unit in enumerate(units, start=1):
        label = str(unit["number_label"]).upper()
        unit["number"] = roman.get(label, int(label) if label.isdigit() else index)
    return [unit for unit in units if unit["concepts"]]


def store_document(
    db: Session,
    *,
    title: str,
    text: str,
    pages: int,
    method: str,
    department_id: Optional[int],
    regulation_id: Optional[int],
    imported_by: Optional[int],
    file_name: Optional[str] = None,
    source_note: Optional[str] = None,
) -> CurriculumDocument:
    raw_dir = embeddings_path = Path(__file__).resolve().parents[3] / "data" / "curriculum" / "extracted"
    raw_dir.mkdir(parents=True, exist_ok=True)
    safe_name = re.sub(r"[^a-zA-Z0-9_.-]", "_", file_name or title)[:80]
    path = raw_dir / f"{dt.datetime.now().strftime('%Y%m%d%H%M%S')}_{safe_name}.txt"
    path.write_text(text, encoding="utf-8")
    document = CurriculumDocument(
        department_id=department_id,
        regulation_id=regulation_id,
        title=title[:240],
        file_name=file_name,
        page_count=pages,
        extraction_method=method,
        status="imported" if method == "text" else "needs_review",
        source_note=source_note,
        imported_by=imported_by,
        raw_text_path=str(path),
    )
    db.add(document)
    db.commit()
    db.refresh(document)
    return document


def load_structured_directory(db: Session, directory: Path) -> List[str]:
    imported = []
    for path in sorted(directory.glob("*.json")):
        payload = json.loads(path.read_text(encoding="utf-8"))
        subjects = payload if isinstance(payload, list) else [payload]
        for subject_payload in subjects:
            import_structured(
                db,
                subject_payload,
                source_note=f"Structured import from {path.name}",
            )
            subject = (
                db.query(Subject)
                .filter(Subject.code == subject_payload["code"])
                .first()
            )
            if subject:
                embed_subject(db, subject)
            imported.append(subject_payload["title"])
    return imported
