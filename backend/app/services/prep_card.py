"""The template prep card (US-028, MD-028): fixed rules over rows the author may already see.

No model, no AI controls and no other person's check-ins. It reads the author's own check-in
rows directly instead of `connection_out().follow_ups`, which mixes in the other person's dates
and `met` (SAD OQ-A14). Own text is always labelled as such and never merged (MN-021).
"""

from datetime import datetime
from uuid import UUID
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import Actor
from app.api.schemas.common import PersonCard
from app.api.schemas.journal import (
    JournalItem,
    JournalNote,
    PrepCard,
    PrepEntry,
    PrepSection,
    PrepUsed,
)
from app.db.models import ConnectionRow, FollowUpReportRow
from app.services import journal, people, policy

QUOTES = 3  # ux.md §10.3
QUOTE_MAX = 220
ITEMS = 5
QUESTIONS = 4
ITEM_QUESTIONS = 2
LAST_QUESTION = "What would make the next month a good one for you?"
EMPTY = "Nothing noted yet. Write a line after you meet."
FROM_NOTE = "From your note"
FROM_ITEMS = "From your open items"

# Every value of the fixed vocabulary has its own wording (a test checks the maps are complete).
CHALLENGE_QUESTIONS = {
    "validating_idea": "How is validating the idea going?",
    "finding_customers": "How is finding customers going?",
    "pricing": "How is working out your pricing going?",
    "cash_flow": "How is managing cash flow going?",
    "raising_capital": "How is raising capital going?",
    "hiring_team": "How is hiring your team going?",
    "finding_cofounder": "How is finding a co-founder going?",
    "time_management": "How is making time for everything going?",
    "scaling_operations": "How is scaling your operations going?",
    "going_digital": "How is going digital going?",
    "licensing_regulation": "How is dealing with licensing and regulation going?",
    "burnout_wellbeing": "How are you looking after yourself at the moment?",
    "family_business_balance": "How is balancing family and business going?",
}
LOOKING_FOR_QUESTIONS = {
    "peer_support": "What kind of peer support would help most now?",
    "accountability_partner": "Are you still looking for an accountability partner?",
    "mentor": "Are you still looking for a mentor?",
    "mentee": "Are you still looking for someone to mentor?",
    "cofounder": "Are you still looking for a co-founder?",
    "collaborators": "Are you still looking for collaborators?",
    "customer_intros": "Which customers would you most like to be introduced to?",
    "investor_intros": "Which investors would you most like to be introduced to?",
    "learning_group": "Are you still looking for a learning group?",
    "fellowship": "Are you still looking for fellowship?",
}
HONG_KONG = ZoneInfo("Asia/Hong_Kong")


def day(moment: datetime) -> str:
    local = moment.astimezone(HONG_KONG)
    return f"{local.day} {local:%B}"


def _last_time(db: Session, actor: Actor, conn: ConnectionRow) -> str:
    """The author's own latest check-in. The other person's rows are never read."""
    report = db.scalar(
        select(FollowUpReportRow)
        .where(
            FollowUpReportRow.connection_id == conn.id,
            FollowUpReportRow.reporter_id == actor.id,
        )
        .order_by(FollowUpReportRow.number.desc())
        .limit(1)
    )
    if report is None:
        return f"You connected on {day(conn.created_at)}. You haven't reported a meet-up yet."
    said = "You met" if report.met else "You reported that you didn't meet"
    if report.usefulness is not None:
        return f"{said}, and rated it {report.usefulness} of 5."
    return f"{said}."


def _quote(note: JournalNote) -> PrepEntry:
    text = note.text or ""
    cut = len(text) > QUOTE_MAX
    shown = text[:QUOTE_MAX].rstrip() + "…" if cut else text
    return PrepEntry(
        text=shown, label=FROM_NOTE, note_id=note.id, noted_at=note.created_at, cut=cut
    )


def _questions(open_items: list[JournalItem], person: PersonCard) -> list[PrepEntry]:
    """At most four, ending with the fixed one. Profile questions use public fields only."""
    own = [
        PrepEntry(text=f"Did this happen: {i.text}", label=FROM_ITEMS, item_id=i.id)
        for i in open_items[:ITEM_QUESTIONS]
    ]
    profile = [PrepEntry(text=CHALLENGE_QUESTIONS[c.value]) for c in person.challenges]
    profile += [PrepEntry(text=LOOKING_FOR_QUESTIONS[v.value]) for v in person.looking_for]
    return [*own, *profile[: QUESTIONS - 1 - len(own)], PrepEntry(text=LAST_QUESTION)]


def template_card(db: Session, actor: Actor, connection_id: UUID) -> PrepCard:
    conn = policy.connection_for_member(db, connection_id, actor.id)
    journal.refuse_if_hidden(db, actor, conn)
    person = people.person_card(db, actor.id, policy.other_member(conn, actor.id))
    mine = journal.entries(db, actor, conn.id)
    quotes = [_quote(n) for n in mine.notes if not n.unreadable][:QUOTES]
    open_items = [i for i in mine.items if not i.done and not i.unreadable]
    sections = [
        PrepSection(
            key="last_time",
            title="Last time",
            entries=[PrepEntry(text=_last_time(db, actor, conn))],
        )
    ]
    if quotes:
        sections.append(PrepSection(key="notes", title=FROM_NOTE, entries=quotes))
    if open_items:
        shown = [PrepEntry(text=i.text or "", label=FROM_ITEMS, item_id=i.id) for i in open_items]
        sections.append(
            PrepSection(
                key="open_items",
                title=FROM_ITEMS,
                entries=shown[:ITEMS],
                more=max(0, len(shown) - ITEMS),
            )
        )
    sections.append(
        PrepSection(
            key="questions",
            title="Questions you could ask",
            entries=_questions(open_items, person),
        )
    )
    return PrepCard(
        mode="template",
        title=f"Before you meet {person.display_name}",
        sections=sections,
        empty_note=None if quotes or open_items else EMPTY,
        footer=f"Put together from your notes, your check-ins and what {person.display_name} "
        "shows on this page.",
        used=PrepUsed(
            notes=len(quotes), items=min(len(open_items), ITEMS), cut=any(q.cut for q in quotes)
        ),
    )
