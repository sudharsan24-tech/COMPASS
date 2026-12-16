"""Opportunity deduplication and change detection."""

from __future__ import annotations

import datetime as dt
import hashlib
import re
from dataclasses import dataclass
from typing import Dict, Optional

from .text import normalize


def fingerprint(company: str, title: str, location: Optional[str] = None) -> str:
    """Stable key for one real posting across sources."""
    title_norm = re.sub(r"\b(senior|sr|junior|jr|lead|staff|principal)\b", "", normalize(title))
    title_norm = re.sub(r"\s+", " ", title_norm).strip()
    location_norm = normalize(location or "")
    raw = f"{normalize(company)}|{title_norm}|{location_norm}"
    return hashlib.sha1(raw.encode("utf-8")).hexdigest()


@dataclass
class SyncDecision:
    action: str  # created | updated | unchanged
    changed_fields: list


def decide(existing: Optional[Dict[str, object]], incoming: Dict[str, object]) -> SyncDecision:
    if existing is None:
        return SyncDecision("created", [])
    changed = [
        key
        for key, value in incoming.items()
        if key not in ("synced_at", "last_seen_at", "embedding") and existing.get(key) != value
    ]
    return SyncDecision("updated" if changed else "unchanged", changed)


def _naive_utc(value):
    """SQLite returns naive datetimes while the sync uses aware ones."""
    if value is None or not isinstance(value, dt.datetime):
        return value
    if value.tzinfo is not None:
        return value.astimezone(dt.timezone.utc).replace(tzinfo=None)
    return value


def should_deactivate(last_seen_at, now, grace_hours: int = 24) -> bool:
    """A posting is only deactivated after a successful, later sync did not see
    it and the grace period passed. Failed syncs never call this."""
    last_seen_at = _naive_utc(last_seen_at)
    now = _naive_utc(now)
    if last_seen_at is None or now is None:
        return False
    delta = (now - last_seen_at).total_seconds() / 3600.0
    return delta > grace_hours
