"""Database engine, session factory and declarative base."""

from __future__ import annotations

import logging
from typing import Generator

from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, declarative_base, sessionmaker

from ..core.config import settings

logger = logging.getLogger("compass.db")

# SQLite serialises writers. A 30 s busy timeout lets a request wait for the
# background sync instead of failing with "database is locked".
connect_args = (
    {"check_same_thread": False, "timeout": 30} if settings.database_url.startswith("sqlite") else {}
)
engine: Engine = create_engine(
    settings.database_url,
    connect_args=connect_args,
    pool_pre_ping=True,
    future=True,
)

SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)
Base = declarative_base()


if settings.database_url.startswith("sqlite"):

    @event.listens_for(engine, "connect")
    def _sqlite_pragmas(dbapi_connection, _record):  # pragma: no cover - trivial
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.close()


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    """Create tables for the local runtime.

    Production uses Alembic migrations (`alembic upgrade head`). SQLite is a
    development fallback, so `create_all` is used there to keep the demo one
    command. PostgreSQL users must run the migration instead.
    """
    from . import models  # noqa: F401  (register mappers)

    if settings.is_postgres:
        logger.info("PostgreSQL configured; run alembic upgrade head before starting.")
    else:
        Base.metadata.create_all(bind=engine)
        logger.info("SQLite schema ready at %s", settings.database_url)
