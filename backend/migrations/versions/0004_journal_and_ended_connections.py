"""soft-ended connections and the relationship journal (PRD v1.3 slice 1; SAD §4, CR-019, CR-021)

`connections.ended_at` replaces hard deletion, and the pair is unique among active rows only, so
a pair can reconnect as a new row. Adds journal_notes, journal_items, prep_consents (written from
slice 2) and journal_export_log, with RLS on and no policies, as on every other table.

Revision ID: 0004
Revises: 0003
"""

import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None

TABLES = ("journal_notes", "journal_items", "prep_consents", "journal_export_log")


def _ts(name: str) -> sa.Column:
    return sa.Column(
        name, sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
    )


def _journal_columns() -> list[sa.Column]:
    return [
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("author_id", sa.Uuid(), nullable=False),
        sa.Column("connection_id", sa.Uuid(), nullable=False),
        sa.Column("body_enc", sa.LargeBinary(), nullable=False),
        sa.Column("key_id", sa.Integer(), nullable=False),
    ]


def _owner_keys() -> list[sa.ForeignKeyConstraint]:
    return [
        sa.ForeignKeyConstraint(["author_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["connection_id"], ["connections.id"], ondelete="CASCADE"),
    ]


def upgrade() -> None:
    op.add_column("connections", sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True))
    # Index first, then drop the constraint: the active pair is unique at every moment.
    op.create_index(
        "uq_connection_active",
        "connections",
        ["user_a", "user_b"],
        unique=True,
        postgresql_where=sa.text("ended_at is null"),
    )
    op.drop_constraint("connections_user_a_user_b_key", "connections", type_="unique")

    op.create_table(
        "journal_notes",
        *_journal_columns(),
        _ts("created_at"),
        _ts("updated_at"),
        *_owner_keys(),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_journal_notes_author", "journal_notes", ["author_id", "connection_id"])
    op.create_table(
        "journal_items",
        *_journal_columns(),
        sa.Column("done_at", sa.DateTime(timezone=True), nullable=True),
        _ts("created_at"),
        _ts("updated_at"),
        *_owner_keys(),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_journal_items_author", "journal_items", ["author_id", "connection_id"])
    op.create_table(
        "prep_consents",
        sa.Column("author_id", sa.Uuid(), nullable=False),
        sa.Column("connection_id", sa.Uuid(), nullable=False),
        _ts("created_at"),
        *_owner_keys(),
        sa.PrimaryKeyConstraint("author_id", "connection_id"),
    )
    op.create_table(
        "journal_export_log",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("actor_id", sa.Uuid(), nullable=False),
        sa.Column("format", sa.String(length=4), nullable=False),
        _ts("created_at"),
        sa.CheckConstraint("format in ('md','json')", name="format_valid"),
        sa.ForeignKeyConstraint(["actor_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    for table in TABLES:
        op.execute(f'ALTER TABLE "{table}" ENABLE ROW LEVEL SECURITY')


def downgrade() -> None:
    # Without `ended_at` an ended connection would look active again, so refuse rather than
    # reconnect people who ended their connection. This also covers the reconnected pair,
    # whose two rows would break the restored unique constraint.
    ended = op.get_bind().scalar(
        sa.text("SELECT count(*) FROM connections WHERE ended_at IS NOT NULL")
    )
    if ended:
        raise RuntimeError(f"0004 cannot be reversed: {ended} ended connection(s) exist")
    for table in TABLES:
        op.drop_table(table)
    op.create_unique_constraint(
        "connections_user_a_user_b_key", "connections", ["user_a", "user_b"]
    )
    op.drop_index("uq_connection_active", table_name="connections")
    op.drop_column("connections", "ended_at")
