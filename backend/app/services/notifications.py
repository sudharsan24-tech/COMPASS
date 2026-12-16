"""In-app notifications."""

from __future__ import annotations

import datetime as dt
from typing import Optional

from sqlalchemy.orm import Session

from ..db.models import Notification, User


def notify(db: Session, user_id: int, title: str, body: str = "", kind: str = "info", link: Optional[str] = None) -> Notification:
    row = Notification(user_id=user_id, title=title, body=body, kind=kind, link=link)
    db.add(row)
    db.flush()
    return row


def list_for(db: Session, user: User, limit: int = 25) -> list:
    rows = (
        db.query(Notification)
        .filter(Notification.user_id == user.id)
        .order_by(Notification.id.desc())
        .limit(limit)
        .all()
    )
    return [
        {
            "id": row.id,
            "title": row.title,
            "body": row.body,
            "kind": row.kind,
            "link": row.link,
            "read": row.read_at is not None,
            "created_at": row.created_at.isoformat() if row.created_at else None,
        }
        for row in rows
    ]


def mark_read(db: Session, user: User, notification_id: int) -> bool:
    row = db.get(Notification, notification_id)
    if row is None or row.user_id != user.id:
        return False
    row.read_at = dt.datetime.now(dt.timezone.utc)
    db.commit()
    return True
