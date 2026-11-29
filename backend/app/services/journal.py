"""The relationship journal: the only module that reads or writes journal rows (CR-018, CR-020).

Every query filters on the session actor as author, and no function takes an author from input.
Text is encrypted in `app/crypto.py`. Nothing here may be imported by suggestions, discovery,
people or admin (MN-018); `tests/test_journal_isolation.py` checks it.

Hiding follows the author's own block only, never the other person's, so a block is not
revealed (AC-027). Deleting one's own rows always works, hidden or not (MD-026).
"""

import logging
import uuid
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field
from typing import Any
from uuid import UUID

from sqlalchemy import and_, delete, func, or_, select
from sqlalchemy.orm import Session

from app import crypto
from app.api.deps import Actor
from app.api.errors import ApiError, conflict, not_found
from app.api.schemas.connections import JournalCounts
from app.api.schemas.journal import (
    JournalItem,
    JournalNote,
    JournalPage,
    JournalTotals,
    PastConnection,
)
from app.db.models import BlockRow, ConnectionRow, User
from app.db.models import JournalItem as ItemRow
from app.db.models import JournalNote as NoteRow
from app.services import policy

log = logging.getLogger("app.journal")

NOTE_MAX = 4000  # MD-026
ITEM_MAX = 280  # SAD §4, OQ-A12
NOTES_PER_CONNECTION = 200  # SAD §4, OQ-A12
OPEN_ITEMS_PER_CONNECTION = 50  # MD-026

Row = NoteRow | ItemRow


# --- encryption ------------------------------------------------------------------------


def _place(row: Row) -> crypto.Place:
    return crypto.Place(row.__tablename__, row.id, row.author_id, row.connection_id)


def _write_text(row: Row, text: str) -> None:
    sealed = crypto.seal(text, _place(row))
    row.body_enc, row.key_id = sealed.body, sealed.key_id


def _read_text(row: Row) -> str | None:
    """None when it cannot be decrypted: the row shows as unreadable and can be deleted."""
    try:
        return crypto.unseal(row.body_enc, row.key_id, _place(row))
    except crypto.Unreadable:
        log.warning("journal row cannot be decrypted table=%s key_id=%s",
                    row.__tablename__, row.key_id)  # fmt: skip
        return None


# --- output ----------------------------------------------------------------------------


def _common(row: Row) -> dict[str, Any]:
    text = _read_text(row)
    return {
        "id": row.id,
        "text": text,
        "unreadable": text is None,
        "created_at": row.created_at,
        "edited_at": row.updated_at if row.updated_at > row.created_at else None,
    }


def _note_out(row: NoteRow) -> JournalNote:
    return JournalNote(**_common(row))


def _item_out(row: ItemRow) -> JournalItem:
    return JournalItem(**_common(row), done=row.done_at is not None, done_at=row.done_at)


def _notes(db: Session, author_id: UUID, connection_id: UUID) -> list[NoteRow]:
    stmt = select(NoteRow).where(
        NoteRow.author_id == author_id, NoteRow.connection_id == connection_id
    )
    return list(db.scalars(stmt.order_by(NoteRow.created_at.desc(), NoteRow.id)))


def _items(db: Session, author_id: UUID, connection_id: UUID) -> list[ItemRow]:
    """Open items first, oldest first; then done items, most recently done first."""
    rows = db.scalars(
        select(ItemRow)
        .where(ItemRow.author_id == author_id, ItemRow.connection_id == connection_id)
        .order_by(ItemRow.created_at, ItemRow.id)
    ).all()
    done = [r for r in rows if r.done_at is not None]
    done.sort(key=lambda r: r.done_at or r.created_at, reverse=True)
    return [r for r in rows if r.done_at is None] + done


@dataclass
class Entries:
    """One author's decrypted rows for one connection."""

    notes: list[JournalNote] = field(default_factory=list)
    items: list[JournalItem] = field(default_factory=list)


def entries(db: Session, actor: Actor, connection_id: UUID) -> Entries:
    return Entries(
        [_note_out(r) for r in _notes(db, actor.id, connection_id)],
        [_item_out(r) for r in _items(db, actor.id, connection_id)],
    )


# --- access ----------------------------------------------------------------------------


def _name(db: Session, user_id: UUID) -> str:
    return db.scalar(select(User.display_name).where(User.id == user_id)) or ""


def hidden(db: Session, actor: Actor, conn: ConnectionRow) -> bool:
    return policy.has_blocked(db, actor.id, policy.other_member(conn, actor.id))


def refuse_if_hidden(db: Session, actor: Actor, conn: ConnectionRow) -> None:
    if hidden(db, actor, conn):
        name = _name(db, policy.other_member(conn, actor.id))
        raise conflict(
            "blocked_by_you",
            f"You blocked {name}, so your notes about them are hidden. Unblock to see them again.",
        )


def _writable(db: Session, actor: Actor, connection_id: UUID) -> ConnectionRow:
    """Active, mine, row locked: limits are counted and a removal is waited for (CR-021)."""
    return policy.connection_for_member(db, connection_id, actor.id, lock=True)


def _own_row[T: (NoteRow, ItemRow)](
    db: Session, model: type[T], actor: Actor, connection_id: UUID, row_id: UUID
) -> T:
    """Another author's id and an unknown id are the same 404 (CR-018)."""
    row = db.scalar(
        select(model).where(
            model.id == row_id,
            model.author_id == actor.id,
            model.connection_id == connection_id,
        )
    )
    if row is None:
        raise not_found()
    return row


# --- one connection --------------------------------------------------------------------


def _total(db: Session, model: type[Row], author_id: UUID, connection_id: UUID, *more: Any) -> int:
    stmt = select(func.count()).select_from(model)
    stmt = stmt.where(model.author_id == author_id, model.connection_id == connection_id, *more)
    return db.scalar(stmt) or 0


def page(db: Session, actor: Actor, connection_id: UUID) -> JournalPage:
    conn = policy.connection_for_member(db, connection_id, actor.id)
    is_hidden = hidden(db, actor, conn)
    shown = Entries() if is_hidden else entries(db, actor, conn.id)
    return JournalPage(
        connection_id=conn.id,
        hidden_by_my_block=is_hidden,
        notes=shown.notes,
        items=shown.items,
        totals=JournalTotals(
            notes=_total(db, NoteRow, actor.id, conn.id),
            items=_total(db, ItemRow, actor.id, conn.id),
        ),
    )


def _check_length(text: str, limit: int, code: str) -> None:
    if len(text) > limit:
        raise ApiError(422, code, f"Keep it under {limit:,} characters: {len(text):,} now.")


def add_note(db: Session, actor: Actor, connection_id: UUID, text: str) -> JournalNote:
    conn = _writable(db, actor, connection_id)
    refuse_if_hidden(db, actor, conn)
    _check_length(text, NOTE_MAX, "note_too_long")
    if _total(db, NoteRow, actor.id, conn.id) >= NOTES_PER_CONNECTION:
        name = _name(db, policy.other_member(conn, actor.id))
        raise conflict(
            "note_limit",
            f"You've reached {NOTES_PER_CONNECTION} notes about {name}. Delete one to add another.",
        )
    stamp = policy.now()
    row = NoteRow(id=uuid.uuid4(), author_id=actor.id, connection_id=conn.id,
                  created_at=stamp, updated_at=stamp)  # fmt: skip
    _write_text(row, text)
    db.add(row)
    db.flush()
    return _note_out(row)


def _refuse_unreadable(row: Row) -> None:
    """Overwriting would destroy text that the right key could still open."""
    if _read_text(row) is None:
        raise conflict("unreadable", "This can't be opened, so it can't be changed.")


def edit_note(
    db: Session, actor: Actor, connection_id: UUID, note_id: UUID, text: str
) -> JournalNote:
    conn = _writable(db, actor, connection_id)
    row = _own_row(db, NoteRow, actor, conn.id, note_id)
    refuse_if_hidden(db, actor, conn)
    _refuse_unreadable(row)
    _check_length(text, NOTE_MAX, "note_too_long")
    _write_text(row, text)
    row.updated_at = policy.now()
    db.flush()
    return _note_out(row)


def _check_open_items(db: Session, actor: Actor, conn: ConnectionRow) -> None:
    open_now = _total(db, ItemRow, actor.id, conn.id, ItemRow.done_at.is_(None))
    if open_now >= OPEN_ITEMS_PER_CONNECTION:
        name = _name(db, policy.other_member(conn, actor.id))
        raise conflict(
            "item_limit",
            f"You have {OPEN_ITEMS_PER_CONNECTION} open items with {name}. "
            "Finish or delete one first.",
        )


def add_item(db: Session, actor: Actor, connection_id: UUID, text: str) -> JournalItem:
    conn = _writable(db, actor, connection_id)
    refuse_if_hidden(db, actor, conn)
    _check_length(text, ITEM_MAX, "item_too_long")
    _check_open_items(db, actor, conn)
    stamp = policy.now()
    row = ItemRow(id=uuid.uuid4(), author_id=actor.id, connection_id=conn.id,
                  created_at=stamp, updated_at=stamp)  # fmt: skip
    _write_text(row, text)
    db.add(row)
    db.flush()
    return _item_out(row)


def edit_item(
    db: Session, actor: Actor, connection_id: UUID, item_id: UUID, text: str, done: bool
) -> JournalItem:
    conn = _writable(db, actor, connection_id)
    row = _own_row(db, ItemRow, actor, conn.id, item_id)
    refuse_if_hidden(db, actor, conn)
    _refuse_unreadable(row)
    _check_length(text, ITEM_MAX, "item_too_long")
    if row.done_at is not None and not done:
        _check_open_items(db, actor, conn)
    if text != _read_text(row):  # ticking is not an edit
        _write_text(row, text)
        row.updated_at = policy.now()
    if done and row.done_at is None:
        row.done_at = policy.now()
    elif not done:
        row.done_at = None
    db.flush()
    return _item_out(row)


def delete_note(db: Session, actor: Actor, connection_id: UUID, note_id: UUID) -> None:
    """Works on an ended connection too: the author may always delete their kept notes."""
    db.delete(_own_row(db, NoteRow, actor, connection_id, note_id))
    db.flush()


def delete_item(db: Session, actor: Actor, connection_id: UUID, item_id: UUID) -> None:
    db.delete(_own_row(db, ItemRow, actor, connection_id, item_id))
    db.flush()


def delete_all(db: Session, author_id: UUID, connection_id: UUID) -> int:
    """Hard-delete the author's notes and items for one connection; returns how many."""
    deleted = 0
    for model in (NoteRow, ItemRow):
        result = db.execute(
            delete(model)
            .where(model.author_id == author_id, model.connection_id == connection_id)
            .returning(model.id)
        )
        deleted += len(result.all())
    return deleted


# --- counts for GET /connections (OQ-UX12) ----------------------------------------------


def counts(
    db: Session, author_id: UUID, conns: Sequence[ConnectionRow]
) -> dict[UUID, JournalCounts]:
    """The actor's own counts per connection, read without decrypting. Zero while hidden."""
    out = {c.id: JournalCounts() for c in conns}
    if not out:
        return out
    for cid, n in db.execute(
        select(NoteRow.connection_id, func.count())
        .where(NoteRow.author_id == author_id, NoteRow.connection_id.in_(out))
        .group_by(NoteRow.connection_id)
    ):
        out[cid].notes = n
    for cid, total, done in db.execute(
        select(ItemRow.connection_id, func.count(), func.count(ItemRow.done_at))
        .where(ItemRow.author_id == author_id, ItemRow.connection_id.in_(out))
        .group_by(ItemRow.connection_id)
    ):
        out[cid].open_items, out[cid].done_items = total - done, done
    blocked = my_blocks(db, author_id)
    for c in conns:
        if policy.other_member(c, author_id) in blocked:
            out[c.id] = JournalCounts()
    return out


def my_blocks(db: Session, author_id: UUID) -> set[UUID]:
    """People the author blocked. Never the other direction (AC-027)."""
    return set(db.scalars(select(BlockRow.blocked_id).where(BlockRow.blocker_id == author_id)))


# --- several connections: past, reflection, export --------------------------------------


def visible_connections(db: Session, actor: Actor, *, ended: bool) -> list[ConnectionRow]:
    """Active connections, or ended ones where the actor still keeps a note or item; people the
    actor blocked are left out."""
    stmt = select(ConnectionRow).where(
        or_(ConnectionRow.user_a == actor.id, ConnectionRow.user_b == actor.id)
    )
    if ended:
        kept = [
            select(model.id)
            .where(model.author_id == actor.id, model.connection_id == ConnectionRow.id)
            .exists()
            for model in (NoteRow, ItemRow)
        ]
        stmt = stmt.where(and_(ConnectionRow.ended_at.is_not(None), or_(*kept)))
        stmt = stmt.order_by(ConnectionRow.ended_at.desc(), ConnectionRow.id)
    else:
        stmt = stmt.where(ConnectionRow.ended_at.is_(None))
        stmt = stmt.order_by(ConnectionRow.created_at.desc(), ConnectionRow.id)
    blocked = my_blocks(db, actor.id)
    return [c for c in db.scalars(stmt) if policy.other_member(c, actor.id) not in blocked]


def past(db: Session, actor: Actor) -> list[PastConnection]:
    """Read-only, name and dates only: no profile, no link to the person, no prep (MD-027)."""
    out = []
    for conn in visible_connections(db, actor, ended=True):
        assert conn.ended_at is not None
        kept = entries(db, actor, conn.id)
        out.append(
            PastConnection(
                connection_id=conn.id,
                display_name=_name(db, policy.other_member(conn, actor.id)),
                connected_at=conn.created_at,
                ended_at=conn.ended_at,
                notes=kept.notes,
                items=kept.items,
            )
        )
    return out


def delete_past(db: Session, actor: Actor, connection_id: UUID) -> None:
    """Delete all my kept notes about one past connection."""
    conn = db.get(ConnectionRow, connection_id)
    if conn is None or conn.ended_at is None or not delete_all(db, actor.id, connection_id):
        raise not_found()


def open_item_count(db: Session, actor: Actor, connection_ids: Iterable[UUID]) -> int:
    return (
        db.scalar(
            select(func.count())
            .select_from(ItemRow)
            .where(
                ItemRow.author_id == actor.id,
                ItemRow.connection_id.in_(list(connection_ids)),
                ItemRow.done_at.is_(None),
            )
        )
        or 0
    )
