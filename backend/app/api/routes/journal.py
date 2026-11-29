"""Relationship journal (US-026 to US-030). Actor's rows only: no path, query or body names an
author (CR-018). The `journal` tag makes responses `no-store` and keeps exception text out of
the logs (`app/main.py`, CR-026)."""

from uuid import UUID

from fastapi import APIRouter, Response

from app.api.deps import CurrentActor
from app.api.errors import error_responses
from app.api.schemas.journal import (
    JournalExport,
    JournalFile,
    JournalItem,
    JournalItemUpdate,
    JournalNote,
    JournalPage,
    JournalText,
    PastConnection,
    PrepCard,
    Reflection,
)
from app.db.session import Db
from app.services import journal, journal_export, prep_card, reflection
from app.services.prep_card import HONG_KONG

router = APIRouter(tags=["journal"], responses=error_responses(401))


@router.get(
    "/connections/{connection_id}/journal",
    response_model=JournalPage,
    responses=error_responses(404),
    summary="My notes and open items about one connection",
)
def get_journal(connection_id: UUID, actor: CurrentActor, db: Db) -> JournalPage:
    """Only what I wrote: the other member of the pair calling this path sees only their own."""
    return journal.page(db, actor, connection_id)


@router.post(
    "/connections/{connection_id}/notes",
    response_model=JournalNote,
    status_code=201,
    responses=error_responses(404, 409, 422),
    summary="Add a note",
)
def add_note(connection_id: UUID, body: JournalText, actor: CurrentActor, db: Db) -> JournalNote:
    """`422 note_too_long` over 4,000 characters, `409 note_limit` at 200 notes,
    `409 blocked_by_you` while I block this person."""
    return journal.add_note(db, actor, connection_id, body.text)


@router.put(
    "/connections/{connection_id}/notes/{note_id}",
    response_model=JournalNote,
    responses=error_responses(404, 409, 422),
    summary="Edit a note",
)
def edit_note(
    connection_id: UUID, note_id: UUID, body: JournalText, actor: CurrentActor, db: Db
) -> JournalNote:
    """`409 unreadable` when the stored note cannot be opened."""
    return journal.edit_note(db, actor, connection_id, note_id, body.text)


@router.delete(
    "/connections/{connection_id}/notes/{note_id}",
    status_code=204,
    responses=error_responses(404),
    summary="Delete a note",
)
def delete_note(connection_id: UUID, note_id: UUID, actor: CurrentActor, db: Db) -> Response:
    """Cannot be undone. Also works for a note kept after the connection ended."""
    journal.delete_note(db, actor, connection_id, note_id)
    return Response(status_code=204)


@router.post(
    "/connections/{connection_id}/items",
    response_model=JournalItem,
    status_code=201,
    responses=error_responses(404, 409, 422),
    summary="Add an open item",
)
def add_item(connection_id: UUID, body: JournalText, actor: CurrentActor, db: Db) -> JournalItem:
    """`422 item_too_long` over 280 characters, `409 item_limit` at 50 open items."""
    return journal.add_item(db, actor, connection_id, body.text)


@router.put(
    "/connections/{connection_id}/items/{item_id}",
    response_model=JournalItem,
    responses=error_responses(404, 409, 422),
    summary="Edit, complete or reopen an item",
)
def edit_item(
    connection_id: UUID, item_id: UUID, body: JournalItemUpdate, actor: CurrentActor, db: Db
) -> JournalItem:
    return journal.edit_item(db, actor, connection_id, item_id, body.text, body.done)


@router.delete(
    "/connections/{connection_id}/items/{item_id}",
    status_code=204,
    responses=error_responses(404),
    summary="Delete an item",
)
def delete_item(connection_id: UUID, item_id: UUID, actor: CurrentActor, db: Db) -> Response:
    journal.delete_item(db, actor, connection_id, item_id)
    return Response(status_code=204)


@router.get(
    "/journal/past", response_model=list[PastConnection], summary="Notes I kept about past ties"
)
def list_past_connections(actor: CurrentActor, db: Db) -> list[PastConnection]:
    """Read-only: display name, dates and my own text. An entry goes when its last row does."""
    return journal.past(db, actor)


@router.delete(
    "/journal/past/{connection_id}",
    status_code=204,
    responses=error_responses(404),
    summary="Delete all my notes about a past connection",
)
def delete_past_connection(connection_id: UUID, actor: CurrentActor, db: Db) -> Response:
    journal.delete_past(db, actor, connection_id)
    return Response(status_code=204)


@router.get(
    "/connections/{connection_id}/prep",
    response_model=PrepCard,
    responses=error_responses(404, 409),
    summary="Prep card for one connection",
)
def get_prep_card(connection_id: UUID, actor: CurrentActor, db: Db) -> PrepCard:
    """Built by code from my notes, items and catch-ups and the person's public fields. No model
    is called, so it works with AI off. `409 blocked_by_you` while I block this person."""
    return prep_card.template_card(db, actor, connection_id)


@router.get("/journal/reflection", response_model=Reflection, summary="Who I enjoy meeting")
def get_reflection(actor: CurrentActor, db: Db) -> Reflection:
    """From my own catch-ups and items on current connections. Changes nothing about matching."""
    return reflection.reflect(db, actor)


@router.post(
    "/journal/export",
    response_model=JournalFile,  # documents the JSON file; the response itself is an attachment
    responses={
        200: {
            "description": "The file, as an attachment: JSON or Markdown, as asked.",
            "content": {"text/markdown": {"schema": {"type": "string"}}},
        },
        **error_responses(409, 422),
    },
    summary="Export my journal",
)
def export_journal(body: JournalExport, actor: CurrentActor, db: Db) -> Response:
    """Built on request and not kept. Logs my id, the time and the format, never content.
    `409 nothing_to_export` when the journal is empty."""
    text, file = journal_export.export(db, actor, body.format)
    media = "text/markdown" if body.format == "md" else "application/json"
    name = f"my-journal-{file.exported_at.astimezone(HONG_KONG):%Y-%m-%d}.{body.format}"
    return Response(
        text.encode(),
        media_type=f"{media}; charset=utf-8",
        headers={"content-disposition": f'attachment; filename="{name}"'},
    )
