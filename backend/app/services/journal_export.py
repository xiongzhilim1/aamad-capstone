"""Export my journal (US-030, MD-030, CR-022).

Built per request from the author's own rows through `JournalFile`, which is the allowlist.
Nothing is kept on the server. The log row is written first: no log row, no file.

Catch-ups of an ended connection are included only while the author still keeps notes or items
for it. Who ended a connection is not stored, and a remover's cleared catch-ups must never be
exported, so the kept notes are what shows that the author is not the remover.
"""

import re
from datetime import datetime
from typing import Literal

from sqlalchemy.orm import Session

from app.api.deps import Actor
from app.api.errors import conflict
from app.api.schemas.journal import (
    ExportCatchUp,
    ExportConnection,
    ExportItem,
    ExportNote,
    JournalFile,
)
from app.db.models import ConnectionRow, JournalExportLog
from app.services import catch_ups, journal, people, policy
from app.services.prep_card import HONG_KONG

UNREADABLE = "(This can't be opened.)"


def _connection(db: Session, actor: Actor, conn: ConnectionRow, name: str) -> ExportConnection:
    mine = journal.entries(db, actor, conn.id)
    return ExportConnection(
        display_name=name,
        connected_at=conn.created_at,
        ended_at=conn.ended_at,
        notes=[ExportNote.model_validate(n.model_dump(exclude={"id"})) for n in mine.notes],
        items=[ExportItem.model_validate(i.model_dump(exclude={"id"})) for i in mine.items],
        catch_ups=[
            ExportCatchUp(on_date=c.on_date, rating=c.rating)
            for c in catch_ups.own(db, actor.id, conn.id)
        ],
    )


def build(db: Session, actor: Actor) -> JournalFile:
    conns = [
        *journal.visible_connections(db, actor, ended=False),
        *journal.visible_connections(db, actor, ended=True),
    ]
    names = people.refs(db, {policy.other_member(c, actor.id) for c in conns})
    parts = [
        _connection(db, actor, c, names[policy.other_member(c, actor.id)].display_name)
        for c in conns
    ]
    return JournalFile(
        exported_at=policy.now(),
        connections=[p for p in parts if p.notes or p.items or p.catch_ups],
    )


def _day(moment: datetime) -> str:
    local = moment.astimezone(HONG_KONG)
    return f"{local.day} {local:%B %Y}"


def _dated(text: str | None, created: datetime, edited: datetime | None) -> tuple[str, str]:
    stamp = _day(created) + (f", edited {_day(edited)}" if edited else "")
    return stamp, UNREADABLE if text is None else text


def _plain(name: str) -> str:
    """Another person's display name, on one line and with no Markdown or HTML effect."""
    return re.sub(r"([\\`*_\[\]<>#!|])", r"\\\1", " ".join(name.split()))


def _quoted(text: str) -> str:
    return "\n".join(f"> {line}".rstrip() for line in text.splitlines())


def _catch_up(c: ExportCatchUp) -> str:
    when = f"{c.on_date.day} {c.on_date:%B %Y}" if c.on_date else "Date not recorded"
    return f"- {when}" + (f", rated {c.rating} of 5" if c.rating is not None else "")


def to_markdown(file: JournalFile) -> str:
    out = ["# My journal", "", f"Exported {_day(file.exported_at)}."]
    for c in file.connections:
        ended = f", ended {_day(c.ended_at)}" if c.ended_at else ""
        out += ["", f"## {_plain(c.display_name)}", "",
                f"Connected {_day(c.connected_at)}{ended}."]  # fmt: skip
        if c.catch_ups:
            out += ["", "### Catch-ups", "", *map(_catch_up, c.catch_ups)]
        if c.items:
            out += ["", "### Open items", ""]
            for i in c.items:
                stamp, text = _dated(i.text, i.created_at, i.edited_at)
                body = "\n  ".join(text.splitlines())
                out.append(f"- [{'x' if i.done else ' '}] {body} ({stamp})")
        if c.notes:
            out += ["", "### Notes"]
            for n in c.notes:
                stamp, text = _dated(n.text, n.created_at, n.edited_at)
                out += ["", f"{stamp}:", "", _quoted(text)]
    return "\n".join(out) + "\n"


def export(db: Session, actor: Actor, fmt: Literal["md", "json"]) -> tuple[str, JournalFile]:
    file = build(db, actor)
    if not file.connections:
        raise conflict("nothing_to_export", "There's nothing to export yet.")
    db.add(JournalExportLog(actor_id=actor.id, format=fmt))
    db.flush()
    text = to_markdown(file) if fmt == "md" else file.model_dump_json(indent=2)
    return text, file
