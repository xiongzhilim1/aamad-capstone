"""Relationship journal, prep card, reflection and export (US-026 to US-030)."""

from datetime import date, datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field, StringConstraints

from app.api.schemas.common import ApiModel
from app.api.schemas.profile import LabelledValue

# Length limits are checked in the service, so the message can give the count (ux.md §10.7).
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


class JournalText(ApiModel):
    text: Text


class JournalItemUpdate(ApiModel):
    """Replaces the item. Ticking it sends the same text with `done: true`."""

    text: Text
    done: bool


class JournalNote(ApiModel):
    id: UUID
    text: str | None = Field(description="Null when the note cannot be opened (`unreadable`).")
    unreadable: bool = Field(description="The text cannot be decrypted; it can still be deleted.")
    created_at: datetime
    edited_at: datetime | None = Field(description="Null when never edited.")


class JournalItem(JournalNote):
    done: bool
    done_at: datetime | None


class JournalTotals(ApiModel):
    """What ending the connection would delete, done items included (ux.md §10.5)."""

    notes: int
    items: int


class JournalPage(ApiModel):
    """My own notes (newest first) and items (open, oldest first, then done) for one connection."""

    connection_id: UUID
    hidden_by_my_block: bool = Field(
        description="I blocked this person: notes and items are empty until I unblock them."
    )
    notes: list[JournalNote]
    items: list[JournalItem]
    totals: JournalTotals = Field(
        description="True counts even while hidden, for the end-connection warning only."
    )


class PastConnection(ApiModel):
    """An ended connection I still keep notes about: name and dates only, read-only (MD-027)."""

    connection_id: UUID
    display_name: str
    connected_at: datetime
    ended_at: datetime
    notes: list[JournalNote]
    items: list[JournalItem]


class PrepEntry(ApiModel):
    text: str
    label: str | None = Field(
        default=None, description='Where it comes from, e.g. "From your note". Shown as is.'
    )
    note_id: UUID | None = None
    item_id: UUID | None = None
    noted_at: datetime | None = Field(default=None, description="The date of a quoted note.")
    cut: bool = Field(default=False, description="The quote was shortened; link to the note.")


class PrepSection(ApiModel):
    key: Literal["last_time", "notes", "open_items", "questions"]
    title: str
    entries: list[PrepEntry]
    more: int = Field(default=0, description="Open items not shown here.")


class PrepUsed(ApiModel):
    notes: int
    items: int
    cut: bool


class PrepCard(ApiModel):
    """Built by code from my own rows and the other person's public fields; no model (MD-028)."""

    mode: Literal["template"]
    title: str
    sections: list[PrepSection]
    empty_note: str | None = Field(description="Shown when I have written nothing yet.")
    footer: str
    used: PrepUsed


class Reflection(ApiModel):
    """Computed from my own check-ins and items. Names and ranks no one (MD-029)."""

    ratings: int = Field(description="How many check-ins I rated. Zero: show the empty wording.")
    check_ins: int
    times_met: int
    average_rating: float | None
    open_items: int
    often_care_about: list[LabelledValue] = Field(
        description="Most common public interests of people I rated 4 or 5; at most two."
    )


class JournalExport(ApiModel):
    """`confirm` says the warning was shown and accepted (AC-028)."""

    format: Literal["md", "json"]
    confirm: Literal[True]


class ExportNote(ApiModel):
    text: str | None
    unreadable: bool
    created_at: datetime
    edited_at: datetime | None


class ExportItem(ExportNote):
    done: bool
    done_at: datetime | None


class ExportCheckIn(ApiModel):
    number: int
    met: bool
    period_start: date | None
    period_end: date | None
    rating: int | None


class ExportConnection(ApiModel):
    display_name: str
    connected_at: datetime
    ended_at: datetime | None
    notes: list[ExportNote]
    items: list[ExportItem]
    check_ins: list[ExportCheckIn]


class JournalFile(ApiModel):
    """The whole file: an allowlist, so nothing else can be in it (MD-030, CR-022)."""

    exported_at: datetime
    connections: list[ExportConnection]
