"""The catch-up log (US-021, MD-015): one person's dated entries that they met a connection.

Every query filters on the actor as author, so an entry reaches only its author (CR-029). The
funnel in `admin.py` uses counts only. Every write takes the connection row lock (CR-021), which
is also what makes the one-entry-per-date and limit checks safe.
"""

from collections.abc import Sequence
from datetime import date, datetime
from uuid import UUID

from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from app.api.deps import Actor
from app.api.errors import ApiError, conflict, not_found
from app.api.schemas.connections import CatchUp, CatchUpWrite
from app.db.models import CatchUpRow, ConnectionRow, User
from app.services import policy

LIMIT = 100  # US-021 AC2


def _out(row: CatchUpRow) -> CatchUp:
    return CatchUp(id=row.id, on_date=row.on_date, rating=row.rating)


def rows(db: Session, author_id: UUID, connection_ids: Sequence[UUID]) -> list[CatchUpRow]:
    """One author's entries, newest date first; entries without a date last."""
    return list(
        db.scalars(
            select(CatchUpRow)
            .where(
                CatchUpRow.author_id == author_id,
                CatchUpRow.connection_id.in_(connection_ids),
            )
            .order_by(
                CatchUpRow.on_date.desc().nulls_last(), CatchUpRow.created_at.desc(), CatchUpRow.id
            )
        )
    )


def own(db: Session, author_id: UUID, connection_id: UUID) -> list[CatchUp]:
    return [_out(r) for r in rows(db, author_id, [connection_id])]


def _check_date(
    db: Session, actor: Actor, conn: ConnectionRow, on_date: date, skip: UUID | None = None
) -> None:
    if on_date > policy.today():
        raise ApiError(422, "date_in_future", "Choose today or an earlier date.")
    taken = select(CatchUpRow.id).where(
        CatchUpRow.author_id == actor.id,
        CatchUpRow.connection_id == conn.id,
        CatchUpRow.on_date == on_date,
    )
    if skip is not None:
        taken = taken.where(CatchUpRow.id != skip)
    if db.scalar(taken.limit(1)) is not None:
        raise conflict(
            "catch_up_same_day",
            f"You've already logged a catch-up on {on_date.day} {on_date:%B}. "
            "Edit that one instead.",
        )


def add(db: Session, actor: Actor, connection_id: UUID, body: CatchUpWrite) -> CatchUp:
    conn = policy.connection_for_member(db, connection_id, actor.id, lock=True)
    _check_date(db, actor, conn, body.on_date)
    held = db.scalar(
        select(func.count())
        .select_from(CatchUpRow)
        .where(CatchUpRow.author_id == actor.id, CatchUpRow.connection_id == conn.id)
    )
    if (held or 0) >= LIMIT:
        other = db.get(User, policy.other_member(conn, actor.id))
        name = other.display_name if other else ""
        raise conflict(
            "catch_up_limit",
            f"You've reached {LIMIT} catch-ups with {name}. Delete one to add another.",
        )
    row = CatchUpRow(
        connection_id=conn.id, author_id=actor.id, on_date=body.on_date, rating=body.rating
    )
    db.add(row)
    db.flush()
    return _out(row)


def _own_row(db: Session, actor: Actor, connection_id: UUID, catch_up_id: UUID) -> CatchUpRow:
    """Another person's id and an unknown id are the same 404."""
    row = db.scalar(
        select(CatchUpRow).where(
            CatchUpRow.id == catch_up_id,
            CatchUpRow.author_id == actor.id,
            CatchUpRow.connection_id == connection_id,
        )
    )
    if row is None:
        raise not_found()
    return row


def edit(
    db: Session, actor: Actor, connection_id: UUID, catch_up_id: UUID, body: CatchUpWrite
) -> CatchUp:
    conn = policy.connection_for_member(db, connection_id, actor.id, lock=True)
    row = _own_row(db, actor, conn.id, catch_up_id)
    _check_date(db, actor, conn, body.on_date, skip=row.id)
    row.on_date, row.rating = body.on_date, body.rating
    row.updated_at = policy.now()
    db.flush()
    return _out(row)


def remove(db: Session, actor: Actor, connection_id: UUID, catch_up_id: UUID) -> None:
    conn = policy.connection_for_member(db, connection_id, actor.id, lock=True)
    db.delete(_own_row(db, actor, conn.id, catch_up_id))
    db.flush()


def clear(db: Session, author_id: UUID, connection_id: UUID, stamp: datetime) -> None:
    """On ending: the remover's entries stay for counts only, with no date, rating or time."""
    db.execute(
        update(CatchUpRow)
        .where(CatchUpRow.author_id == author_id, CatchUpRow.connection_id == connection_id)
        .values(on_date=None, rating=None, created_at=stamp, updated_at=stamp)
    )
