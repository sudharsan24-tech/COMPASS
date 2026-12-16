"""Greenhouse public job board adapter.

Endpoint (public, no key):
    GET https://boards-api.greenhouse.io/v1/boards/{board}/jobs?content=true

Fields are normalised. Greenhouse does not publish salary, vacancy counts or
eligibility, so COMPASS stores None for those and the UI shows "not published
by the source" instead of inventing values.
"""

from __future__ import annotations

import datetime as dt
import html
import re
from typing import Dict, List, Optional

import httpx

from ...core.config import settings

BASE = "https://boards-api.greenhouse.io/v1/boards"

TAG_RE = re.compile(r"<[^>]+>")
SPACE_RE = re.compile(r"[ \t\r\f\v]+")


def clean_html(raw: Optional[str]) -> str:
    if not raw:
        return ""
    raw = raw.replace("</p>", "\n\n").replace("<br>", "\n").replace("<br/>", "\n").replace("<li>", "\n- ")
    text = html.unescape(TAG_RE.sub(" ", raw))
    lines = [SPACE_RE.sub(" ", line).strip() for line in text.split("\n")]
    cleaned = "\n".join(line for line in lines if line)
    return re.sub(r"\n{3,}", "\n\n", cleaned).strip()


def _parse_datetime(value: Optional[str]) -> Optional[dt.datetime]:
    if not value:
        return None
    try:
        parsed = dt.datetime.fromisoformat(value.replace("Z", "+00:00"))
        return parsed if parsed.tzinfo else parsed.replace(tzinfo=dt.timezone.utc)
    except ValueError:
        return None


def company_name(board: str) -> str:
    return board.replace("-", " ").replace("_", " ").title()


def normalize(job: dict, board: str) -> Dict[str, object]:
    location = (job.get("location") or {}).get("name") or ""
    metadata = job.get("metadata") or []
    employment = None
    for item in metadata if isinstance(metadata, list) else []:
        name = str(item.get("name", "")).lower()
        if "employment" in name or name in {"type", "job type"}:
            employment = str(item.get("value"))
    internal_id = str(job.get("internal_job_id") or job.get("id"))
    return {
        "external_id": f"gh-{board}-{internal_id}",
        "kind": "job",
        "company_name": company_name(board),
        "title": job.get("title", "Untitled role"),
        "location": location,
        "is_remote": "remote" in location.lower(),
        "description": clean_html(job.get("content")),
        "employment_type": employment,
        "apply_url": job.get("absolute_url") or "",
        "posted_at": _parse_datetime(job.get("updated_at")),
        "source_note": "Greenhouse public board. Posted time is the source update time.",
    }


async def fetch_board(board: str, timeout: float = 25.0) -> List[Dict[str, object]]:
    url = f"{BASE}/{board}/jobs"
    async with httpx.AsyncClient(timeout=timeout, headers={"User-Agent": "COMPASS/1.0 (educational project)"}) as client:
        response = await client.get(url, params={"content": "true"})
        response.raise_for_status()
        payload = response.json()
    jobs = payload.get("jobs") or []
    return [normalize(job, board) for job in jobs if job.get("absolute_url")]


async def check_board(board: str, timeout: float = 10.0) -> Dict[str, object]:
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            response = await client.get(f"{BASE}/{board}/jobs")
        if response.status_code == 404:
            return {"board": board, "healthy": False, "error": "Board not found (404)"}
        response.raise_for_status()
        jobs = response.json().get("jobs") or []
        return {"board": board, "healthy": True, "jobs": len(jobs)}
    except Exception as exc:
        return {"board": board, "healthy": False, "error": f"{type(exc).__name__}: {exc}"}


def configured_boards() -> List[str]:
    return settings.greenhouse_board_list
