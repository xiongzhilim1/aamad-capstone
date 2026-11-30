"""Requests, connections, contact sharing, blocks, reports, catch-ups (US-007-010, US-021)."""

from datetime import date, datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import Field, StringConstraints

from app.api.schemas.common import ApiModel, PersonCard, PersonRef
from app.api.schemas.profile import ContactDetails


class RequestCreate(ApiModel):
    recipient_id: UUID


class ConnectionRequest(ApiModel):
    """A pending request. Contains no contact fields (MN-002)."""

    id: UUID
    direction: Literal["incoming", "outgoing"]
    person: PersonCard
    created_at: datetime


class RequestInbox(ApiModel):
    """Pending requests only. A declined request stays in `outgoing` for its sender,
    so a decline is never revealed (OQ-06 default)."""

    incoming: list[ConnectionRequest]
    outgoing: list[ConnectionRequest]


class ContactSharing(ApiModel):
    mine: bool
    theirs: bool


class CatchUp(ApiModel):
    """An entry in my own log. The other person's entries are never sent (CR-029)."""

    id: UUID
    on_date: date | None = Field(description="Null when the day was not recorded.")
    rating: int | None = Field(ge=1, le=5)


class CatchUpWrite(ApiModel):
    on_date: date = Field(description="The day we met: today or earlier, in Hong Kong.")
    rating: int | None = Field(default=None, ge=1, le=5)


class JournalCounts(ApiModel):
    """My own journal counts for one connection, read without decrypting (ux.md OQ-UX12). All
    zero while I block this person; the other person's block changes nothing."""

    notes: int = 0
    open_items: int = 0
    done_items: int = 0


class Connection(ApiModel):
    id: UUID
    person: PersonCard
    connected_at: datetime
    contact_sharing: ContactSharing
    their_contact: ContactDetails | None = Field(
        default=None, description="Present only while both sides share (AC-004)."
    )
    catch_ups: list[CatchUp] = Field(description="My own entries only, newest first.")
    journal: JournalCounts


class ConnectionEnd(ApiModel):
    """The confirmation is part of the request, so nothing ends by accident (US-027 AC1)."""

    confirm: Literal[True]


class ContactShareUpdate(ApiModel):
    share: bool


class BlockCreate(ApiModel):
    user_id: UUID


class Block(ApiModel):
    person: PersonRef
    created_at: datetime


class ReportCreate(ApiModel):
    subject_id: UUID
    reason: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]


class ReportReceipt(ApiModel):
    id: UUID
    created_at: datetime
