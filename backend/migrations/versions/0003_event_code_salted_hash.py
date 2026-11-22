"""event check-in codes: salted scrypt hash, independent of SESSION_SECRET (QA-001)

Widens event_checkin_codes.code_hash to hold "scrypt$n$r$p$salt$hash". Existing rows hold
the old HMAC(SESSION_SECRET) form, which the new verifier refuses (fails closed), so they
are switched off here: hosts rotate to get a new code, and `python -m app.seed --reset`
recreates the demo code CAFE42 in the new form.

Revision ID: 0003
Revises: 0002
"""

import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.alter_column(
        "event_checkin_codes",
        "code_hash",
        existing_type=sa.String(length=64),
        type_=sa.String(length=128),
        existing_nullable=False,
    )
    op.execute("UPDATE event_checkin_codes SET active = false WHERE code_hash NOT LIKE 'scrypt$%'")


def downgrade() -> None:
    # New-form hashes do not fit 64 chars and the old verifier cannot read them.
    op.execute("DELETE FROM event_checkin_codes WHERE length(code_hash) > 64")
    op.alter_column(
        "event_checkin_codes",
        "code_hash",
        existing_type=sa.String(length=128),
        type_=sa.String(length=64),
        existing_nullable=False,
    )
