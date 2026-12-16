"""Deterministic resume checks. No generated claim is trusted here."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Dict, List

REQUIRED_SECTIONS = ["summary", "education", "skills", "projects"]
ACTION_VERBS = {
    "built", "designed", "implemented", "developed", "led", "improved", "reduced",
    "automated", "analysed", "analyzed", "deployed", "tested", "created", "optimised",
    "optimized", "integrated", "delivered", "migrated", "documented", "mentored",
}
NUMBER_RE = re.compile(r"\b\d+(?:\.\d+)?\s?(?:%|ms|s|x|k|m|users|students|records|requests)\b", re.IGNORECASE)


@dataclass
class ResumeCheck:
    ats_score: float
    completeness: float
    issues: List[str] = field(default_factory=list)
    checks: Dict[str, bool] = field(default_factory=dict)


def evaluate(content: Dict[str, object]) -> ResumeCheck:
    checks: Dict[str, bool] = {}
    issues: List[str] = []
    points = 0.0
    total = 0.0

    def check(name: str, passed: bool, weight: float, message: str) -> None:
        nonlocal points, total
        checks[name] = passed
        total += weight
        if passed:
            points += weight
        else:
            issues.append(message)

    check("sections", all(content.get(section) for section in REQUIRED_SECTIONS), 3,
          "Add the missing core sections: summary, education, skills, projects.")
    contact = content.get("contact") or {}
    check("contact", bool(contact.get("email")), 1, "Add a contact email so recruiters can reach you.")
    check("headline", bool(content.get("headline")), 1, "Add a professional headline.")
    check("summary", len(str(content.get("summary", ""))) >= 80, 2,
          "Write a summary of at least two sentences.")

    skills = content.get("skills") or []
    check("skills", len(skills) >= 5, 2, "List at least five evidenced skills.")

    projects = content.get("projects") or []
    check("projects", len(projects) >= 1, 2, "Add at least one project with a result.")
    descriptions = " ".join(str(item.get("description", "")) for item in projects if isinstance(item, dict))
    check("metrics", bool(NUMBER_RE.search(descriptions)), 2,
          "Add a measurable result to a project, for example 'reduced query time by 40%'.")
    verbs = {word for word in re.findall(r"[a-z]+", descriptions.lower())}
    check("action_verbs", bool(verbs & ACTION_VERBS), 1, "Start project bullets with action verbs.")

    education = content.get("education") or []
    check("education", bool(education), 2, "Add your education entry.")

    ats = round(points / total * 100, 1) if total else 0.0
    filled = sum(1 for key, value in content.items() if value)
    completeness = round(min(filled / 9.0, 1.0) * 100, 1)
    return ResumeCheck(ats_score=ats, completeness=completeness, issues=issues, checks=checks)


def unsupported_claims(text: str, allowed: List[str]) -> List[str]:
    """Flag technology-like claims in `text` that have no support in `allowed`.

    Only tokens that look like product or technology names are checked: all
    caps (SQL, AWS), mixed case (PyTorch, PostgreSQL) or containing +, # or a
    dot (C++, C#, Node.js). Ordinary capitalised words at the start of a
    sentence are ignored, so a normal English line is not rejected.
    """
    allowed_blob = " ".join(allowed).lower()
    flagged: List[str] = []
    seen: set[str] = set()
    for match in re.finditer(r"\b[A-Za-z][A-Za-z0-9+#.]{1,20}\b", text):
        token = match.group(0)
        if token in seen or not token[0].isupper():
            continue
        seen.add(token)
        before = text[: match.start()].rstrip()
        sentence_start = before == "" or before.endswith((".", "!", "?", ":"))
        # A capitalised word at the start of a sentence is ordinary English.
        if sentence_start and not token.isupper():
            continue
        if token.lower() in allowed_blob:
            continue
        flagged.append(token)
    return flagged
