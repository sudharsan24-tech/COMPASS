"""Safe document extraction for curriculum and resume uploads.

Uploads are validated by size and magic bytes before parsing. Parsed text is
returned to the caller and never written to a public directory. PyMuPDF is
AGPL-3.0; see THIRD_PARTY_NOTICES.md. This module is the only place that imports
it, so it can be replaced.
"""

from __future__ import annotations

import io
import re
from dataclasses import dataclass, field
from typing import List, Optional

from ..core.config import settings

PDF_MAGIC = b"%PDF-"
DOCX_MAGIC = b"PK\x03\x04"
MAX_BYTES = settings.max_upload_mb * 1024 * 1024


class DocumentError(ValueError):
    pass


@dataclass
class ExtractedDocument:
    text: str
    pages: int
    method: str  # text | ocr_required
    warnings: List[str] = field(default_factory=list)


def validate_upload(data: bytes, filename: str) -> str:
    if len(data) == 0:
        raise DocumentError("The file is empty.")
    if len(data) > MAX_BYTES:
        raise DocumentError(f"The file is larger than {settings.max_upload_mb} MB.")
    lower = filename.lower()
    if lower.endswith(".pdf"):
        if not data.startswith(PDF_MAGIC):
            raise DocumentError("The file does not look like a PDF.")
        return "pdf"
    if lower.endswith(".docx"):
        if not data.startswith(DOCX_MAGIC):
            raise DocumentError("The file does not look like a DOCX document.")
        return "docx"
    if lower.endswith((".txt", ".md")):
        return "text"
    raise DocumentError("Only PDF, DOCX, TXT and MD files are supported.")


def extract_pdf(data: bytes) -> ExtractedDocument:
    import fitz  # PyMuPDF

    try:
        document = fitz.open(stream=data, filetype="pdf")
    except Exception as exc:
        raise DocumentError(f"Could not open the PDF: {type(exc).__name__}") from exc
    try:
        if document.page_count > 80:
            raise DocumentError("The PDF has more than 80 pages.")
        parts: List[str] = []
        empty_pages = 0
        for page in document:
            text = page.get_text("text")
            if len(text.strip()) < 20:
                empty_pages += 1
            parts.append(text)
        text = "\n".join(parts)
        warnings: List[str] = []
        method = "text"
        if empty_pages > max(1, document.page_count // 2):
            method = "ocr_required"
            warnings.append(
                "Most pages have no text layer. This looks like a scanned document. "
                "Use the OCR path and review the result before publishing."
            )
        return ExtractedDocument(text=text, pages=document.page_count, method=method, warnings=warnings)
    finally:
        document.close()


def extract_docx(data: bytes) -> ExtractedDocument:
    from docx import Document as DocxDocument

    try:
        document = DocxDocument(io.BytesIO(data))
    except Exception as exc:
        raise DocumentError(f"Could not open the DOCX file: {type(exc).__name__}") from exc
    paragraphs = [paragraph.text for paragraph in document.paragraphs]
    for table in document.tables:
        for row in table.rows:
            paragraphs.append(" | ".join(cell.text.strip() for cell in row.cells))
    text = "\n".join(line for line in paragraphs if line.strip())
    return ExtractedDocument(text=text, pages=1, method="text")


def extract(data: bytes, filename: str) -> ExtractedDocument:
    kind = validate_upload(data, filename)
    if kind == "pdf":
        return extract_pdf(data)
    if kind == "docx":
        return extract_docx(data)
    return ExtractedDocument(text=data.decode("utf-8", errors="replace"), pages=1, method="text")


# ---------------------------------------------------------------------------
# Writing
# ---------------------------------------------------------------------------
def build_resume_pdf(content: dict) -> bytes:
    import fitz

    document = fitz.open()
    page = document.new_page(width=595, height=842)  # A4 points
    margin = 56
    width = 595 - margin * 2
    y = margin
    fonts = ("helv", "hebo")

    def write(text: str, size: int, bold: bool = False, gap: int = 6, colour=(0.09, 0.15, 0.33)) -> None:
        nonlocal y, page
        font = fonts[1] if bold else fonts[0]
        rect = fitz.Rect(margin, y, margin + width, y + 500)
        needed = fitz.get_text_length(text, fontname=font, fontsize=size)
        lines = max(1, int(needed / width) + text.count("\n") + 1)
        height = lines * (size + 4) + gap
        if y + height > 842 - margin:
            page = document.new_page(width=595, height=842)
            y = margin
            rect = fitz.Rect(margin, y, margin + width, y + 500)
        page.insert_textbox(rect, text, fontsize=size, fontname=font, color=colour, align=0)
        y += height

    contact = content.get("contact") or {}
    name = content.get("name") or "Student"
    write(name.upper(), 20, bold=True, gap=2, colour=(0.04, 0.09, 0.2))
    if content.get("headline"):
        write(str(content["headline"]), 11, gap=2, colour=(0.39, 0.36, 1.0))
    line = " · ".join(
        str(value) for value in [contact.get("email"), contact.get("phone"), contact.get("location"), contact.get("github"), contact.get("linkedin")] if value
    )
    if line:
        write(line, 9, gap=10)

    def section(title: str) -> None:
        nonlocal y
        if y > 790:
            pass
        write(title.upper(), 10, bold=True, gap=2, colour=(1.0, 0.5, 0.29))
        page.draw_line(fitz.Point(margin, y - 2), fitz.Point(margin + width, y - 2), color=(0.85, 0.87, 0.95), width=0.8)

    if content.get("summary"):
        section("Summary")
        write(str(content["summary"]), 9.5)

    skills = content.get("skills") or []
    if skills:
        section("Skills")
        write(" · ".join(str(skill) for skill in skills), 9.5)

    projects = content.get("projects") or []
    if projects:
        section("Projects")
        for project in projects:
            if isinstance(project, dict):
                write(str(project.get("title", "Project")), 9.5, bold=True, gap=2)
                if project.get("tech"):
                    write(str(project["tech"]), 8.5, gap=2, colour=(0.35, 0.38, 0.5))
                if project.get("description"):
                    write(str(project["description"]), 9.5)
                if project.get("url"):
                    write(str(project["url"]), 8.5, gap=6, colour=(0.39, 0.36, 1.0))

    education = content.get("education") or []
    if education:
        section("Education")
        for item in education:
            if isinstance(item, dict):
                write(f"{item.get('degree', '')} — {item.get('institution', '')}", 9.5, bold=True, gap=2)
                details = " · ".join(str(value) for value in [item.get("years"), item.get("score")] if value)
                if details:
                    write(details, 8.5, gap=6, colour=(0.35, 0.38, 0.5))

    achievements = content.get("achievements") or []
    if achievements:
        section("Achievements")
        for item in achievements:
            write(f"• {item}", 9.5, gap=2)

    data = document.tobytes()
    document.close()
    return data


def build_resume_docx(content: dict) -> bytes:
    from docx import Document as DocxDocument
    from docx.shared import Pt

    document = DocxDocument()
    style = document.styles["Normal"]
    style.font.name = "Calibri"
    style.font.size = Pt(10.5)

    heading = document.add_paragraph()
    run = heading.add_run((content.get("name") or "Student").upper())
    run.bold = True
    run.font.size = Pt(18)
    if content.get("headline"):
        line = document.add_paragraph()
        line.add_run(str(content["headline"])).italic = True
    contact = content.get("contact") or {}
    contact_line = " · ".join(str(value) for value in contact.values() if value)
    if contact_line:
        document.add_paragraph(contact_line)

    def add_section(title: str) -> None:
        paragraph = document.add_paragraph()
        run = paragraph.add_run(title.upper())
        run.bold = True
        run.font.size = Pt(11)

    if content.get("summary"):
        add_section("Summary")
        document.add_paragraph(str(content["summary"]))
    if content.get("skills"):
        add_section("Skills")
        document.add_paragraph(" · ".join(str(skill) for skill in content["skills"]))
    if content.get("projects"):
        add_section("Projects")
        for project in content["projects"]:
            if isinstance(project, dict):
                paragraph = document.add_paragraph()
                paragraph.add_run(str(project.get("title", "Project"))).bold = True
                if project.get("tech"):
                    document.add_paragraph(str(project["tech"]))
                if project.get("description"):
                    document.add_paragraph(str(project["description"]))
    if content.get("education"):
        add_section("Education")
        for item in content["education"]:
            if isinstance(item, dict):
                document.add_paragraph(f"{item.get('degree', '')} — {item.get('institution', '')}")
    if content.get("achievements"):
        add_section("Achievements")
        for item in content["achievements"]:
            document.add_paragraph(f"• {item}")

    buffer = io.BytesIO()
    document.save(buffer)
    return buffer.getvalue()


EMAIL_RE = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")
PHONE_RE = re.compile(r"(?:\+?\d[\d\s-]{8,14}\d)")
