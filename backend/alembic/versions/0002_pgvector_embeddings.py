"""Add pgvector columns and indexes for PostgreSQL.

On SQLite this migration is a no-op: embeddings stay in the JSON columns that
the application reads through the same model attributes. On PostgreSQL it adds
a `vector(384)` column next to each JSON embedding column, backfills it, and
creates an ivfflat index for cosine search.

Revision ID: 0002_pgvector
Revises: ade50ca70db1
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0002_pgvector"
down_revision = "ade50ca70db1"
branch_labels = None
depends_on = None

TABLES = ("knowledge_chunks", "skills", "career_roles", "concepts")


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return
    op.execute("CREATE EXTENSION IF NOT EXISTS vector")
    for table in TABLES:
        op.execute(f"ALTER TABLE {table} ADD COLUMN IF NOT EXISTS embedding_vec vector(384)")
        op.execute(
            f"""
            UPDATE {table}
            SET embedding_vec = (
                SELECT array_agg(value::float8 ORDER BY ordinality)::vector
                FROM json_array_elements_text(embedding) WITH ORDINALITY AS t(value, ordinality)
            )
            WHERE embedding IS NOT NULL AND embedding_vec IS NULL
            """
        )
        op.execute(
            f"CREATE INDEX IF NOT EXISTS ix_{table}_embedding_vec "
            f"ON {table} USING ivfflat (embedding_vec vector_cosine_ops) WITH (lists = 100)"
        )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return
    for table in TABLES:
        op.execute(f"DROP INDEX IF EXISTS ix_{table}_embedding_vec")
        op.execute(f"ALTER TABLE {table} DROP COLUMN IF EXISTS embedding_vec")
