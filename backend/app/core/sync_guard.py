"""Single flight guard for manual opportunity synchronisation."""

from __future__ import annotations

import threading
import time

_LOCK = threading.Lock()
_LAST_RUN = 0.0
WINDOW_SECONDS = 300


def acquire(window: int = WINDOW_SECONDS) -> bool:
    global _LAST_RUN
    now = time.monotonic()
    with _LOCK:
        if now - _LAST_RUN < window:
            return False
        _LAST_RUN = now
        return True


def reset() -> None:
    global _LAST_RUN
    with _LOCK:
        _LAST_RUN = 0.0
