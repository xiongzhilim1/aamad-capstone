"""catch-up log replaces follow_up_reports (US-021 revision 2026-11-29; SAD change: catch-up log)

Copies the reports that say the pair met; a date range becomes its end, else its start, else the
Hong Kong day of the last update, and never a future day. Rows a remover cleared keep no date.
"We did not meet" reports and date ranges are not kept, so the way down cannot restore them.

Revision ID: 0005
Revises: 0004
"""

import sqlalchemy as sa
from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def _ts(name: str) -> sa.Column:
    return sa.Column(
        name, sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
    )


def upgrade() -> None:
    op.create_table(
        "catch_ups",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("connection_id", sa.Uuid(), nullable=False),
        sa.Column("author_id", sa.Uuid(), nullable=False),
        sa.Column("on_date", sa.Date(), nullable=True),
        sa.Column("rating", sa.Integer(), nullable=True),
        _ts("created_at"),
        _ts("updated_at"),
        sa.CheckConstraint("rating between 1 and 5", name="rating_valid"),
        sa.ForeignKeyConstraint(["connection_id"], ["connections.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["author_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_catch_ups_author", "catch_ups", ["author_id", "connection_id"])
    op.execute(
        """
        INSERT INTO catch_ups (id, connection_id, author_id, on_date, rating, created_at, updated_at)
        SELECT gen_random_uuid(), f.connection_id, f.reporter_id,
               CASE WHEN c.ended_at IS NOT NULL AND f.updated_at = c.created_at
                         AND f.period_start IS NULL AND f.period_end IS NULL
                         AND f.usefulness IS NULL
                    THEN NULL
                    ELSE LEAST(
                        COALESCE(f.period_end, f.period_start,
                                 (f.updated_at AT TIME ZONE 'Asia/Hong_Kong')::date),
                        (now() AT TIME ZONE 'Asia/Hong_Kong')::date)
               END,
               f.usefulness, f.updated_at, f.updated_at
        FROM follow_up_reports f JOIN connections c ON c.id = f.connection_id
        WHERE f.met
        """
    )
    op.execute('ALTER TABLE "catch_ups" ENABLE ROW LEVEL SECURITY')
    op.drop_table("follow_up_reports")


def downgrade() -> None:
    op.create_table(
        "follow_up_reports",
        sa.Column("connection_id", sa.Uuid(), nullable=False),
        sa.Column("number", sa.Integer(), nullable=False),
        sa.Column("reporter_id", sa.Uuid(), nullable=False),
        sa.Column("met", sa.Boolean(), nullable=False),
        sa.Column("period_start", sa.Date(), nullable=True),
        sa.Column("period_end", sa.Date(), nullable=True),
        sa.Column("usefulness", sa.Integer(), nullable=True),
        _ts("updated_at"),
        sa.CheckConstraint("number in (1, 2)", name="number_valid"),
        sa.ForeignKeyConstraint(["connection_id"], ["connections.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["reporter_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("connection_id", "number", "reporter_id"),
    )
    # The first two entries of each person become their first and second report.
    op.execute(
        """
        INSERT INTO follow_up_reports
            (connection_id, number, reporter_id, met, period_start, period_end, usefulness, updated_at)
        SELECT connection_id, n, author_id, true, on_date, on_date, rating, updated_at
        FROM (SELECT *, row_number() OVER (PARTITION BY connection_id, author_id
                                           ORDER BY on_date NULLS FIRST, created_at, id) AS n
              FROM catch_ups) numbered
        WHERE n <= 2
        """
    )
    op.execute('ALTER TABLE "follow_up_reports" ENABLE ROW LEVEL SECURITY')
    op.drop_table("catch_ups")
