"""avatar number on users, set for the demo people (PRD v1.3 slice 2, ux.md 12.8)

The numbers are a frozen copy of the order in app/seed.py: drawn once at random, so they follow no
name, stage, faith or other field (MN-025, OQ-13). They are keyed by the seed's fixed ids, so a
database seeded earlier needs no reseed and any other user keeps none.

Revision ID: 0006
Revises: 0005
"""

import sqlalchemy as sa
from alembic import op

revision = "0006"
down_revision = "0005"
branch_labels = None
depends_on = None

DEMO_PEOPLE = {
    "36903d65-b949-516d-bf7c-e8bf4628ad9c": 22,
    "ef126ed2-87b2-57ff-808b-2a2d9e8e560a": 3,
    "5adcb30e-1d80-5807-9f28-bd7fd754543a": 10,
    "7ce9bbcf-be14-5d94-803d-96c6b2cb9ca3": 1,
    "612ada28-640c-5a39-abe9-00e8fc7829e8": 6,
    "945db1ab-377f-5a9b-a3a6-74cd5330238e": 15,
    "e551a29e-fc5d-535a-aab6-1a4ea1b2f386": 5,
    "7618d524-fcec-5b97-96fa-c1a613c4a7d7": 2,
    "6601f54a-055e-5dc7-bcce-b74d21b0b1b8": 24,
    "03d60b28-9efc-5c99-bc4b-8b1cecffc7ba": 7,
    "0b28f149-2c1d-5786-872c-4225ac2bb904": 8,
    "7a38a599-6e94-5394-8435-151e7a9a56f8": 23,
    "45a87a21-3392-52f6-aac8-a67f240c78df": 21,
}


def upgrade() -> None:
    op.add_column("users", sa.Column("avatar", sa.Integer(), nullable=True))
    op.create_check_constraint("avatar_valid", "users", "avatar between 1 and 99")
    users = sa.table("users", sa.column("id", sa.Uuid()), sa.column("avatar", sa.Integer()))
    for user_id, number in DEMO_PEOPLE.items():
        op.execute(
            users.update()
            .where(users.c.id == sa.literal(user_id, sa.Uuid(as_uuid=False)))
            .values(avatar=number)
        )


def downgrade() -> None:
    op.drop_constraint("avatar_valid", "users", type_="check")
    op.drop_column("users", "avatar")
