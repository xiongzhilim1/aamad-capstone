"""Who you enjoy meeting (US-029, MD-029): the author's own ratings, counted by code.

Reads only the author's check-ins and open items on active connections, and the public
interests of people they rated. No names, no ranking, no model, and nothing is stored.
"""

from collections import Counter

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import Actor
from app.api.schemas.journal import Reflection
from app.api.schemas.profile import LabelledValue
from app.db.models import FollowUpReportRow
from app.domain import vocab
from app.services import journal, people, policy

ENJOYED = 4  # rated 4 or 5
TAGS = 2


def reflect(db: Session, actor: Actor) -> Reflection:
    conns = journal.visible_connections(db, actor, ended=False)
    other = {c.id: policy.other_member(c, actor.id) for c in conns}
    reports = db.scalars(
        select(FollowUpReportRow).where(
            FollowUpReportRow.reporter_id == actor.id,
            FollowUpReportRow.connection_id.in_(list(other)),
        )
    ).all()
    rated = [(r, r.usefulness) for r in reports if r.usefulness is not None]
    enjoyed = {other[r.connection_id] for r, stars in rated if stars >= ENJOYED}
    tally: Counter[str] = Counter()
    for profile in people.load_profiles(db, enjoyed).values():
        tally.update(profile.public("interests"))  # each person counts once
    order = [i.value for i in vocab.Interest]
    top = sorted(tally, key=lambda t: (-tally[t], order.index(t)))[:TAGS]
    return Reflection(
        ratings=len(rated),
        check_ins=len(reports),
        times_met=sum(r.met for r in reports),
        average_rating=round(sum(s for _, s in rated) / len(rated), 1) if rated else None,
        open_items=journal.open_item_count(db, actor, other),
        often_care_about=[LabelledValue(value=t, label=vocab.label(t)) for t in top],
    )
