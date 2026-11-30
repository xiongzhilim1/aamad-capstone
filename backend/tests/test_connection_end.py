"""CR-021 (AC-026, AC-027, US-027): ending a connection leaves no residual access.

Written before the feature. Journal rows are inserted directly as opaque bytes, so these tests
do not depend on encryption or on the journal routes.
"""

import json
import threading
from collections.abc import Callable
from datetime import date
from uuid import UUID

import pytest
from sqlalchemy import delete, func, select

from app.api.deps import Actor
from app.db.models import (
    CatchUpRow,
    ConnectionRequestRow,
    ConnectionRow,
    ContactShare,
    JournalItem,
    JournalNote,
    PrepConsent,
    User,
)
from app.db.session import new_session
from app.services import connections
from tests.helpers import Api, uid

ApiFactory = Callable[..., Api]
CONN = uid("conn-sam-lily")
REMOVE = f"/connections/{CONN}/remove"
YES = {"confirm": True}


def actor(persona: str) -> Actor:
    with new_session() as db:
        u = db.get(User, UUID(uid(persona)))
        assert u is not None
        return Actor(u.id, "test", u.is_admin, u.is_organiser, u.display_name)


def put_journal(persona: str, connection_id: str = CONN) -> None:
    with new_session() as db:
        who, conn = UUID(uid(persona)), UUID(connection_id)
        db.add_all([
            JournalNote(author_id=who, connection_id=conn, body_enc=b"opaque", key_id=1),
            JournalItem(author_id=who, connection_id=conn, body_enc=b"opaque", key_id=1),
            PrepConsent(author_id=who, connection_id=conn),
        ])  # fmt: skip
        db.commit()


def count(model: type, *where: object) -> int:
    with new_session() as db:
        return db.scalar(select(func.count()).select_from(model).where(*where)) or 0  # type: ignore[arg-type]


def funnel(api: ApiFactory) -> dict[str, tuple[int, int | None]]:
    units = api("ada").ok("GET", "/admin/metrics")["funnel"]
    return {u["key"]: (u["count"], u["denominator"]) for u in units}


def reconnect(api: ApiFactory, sender: str = "sam", recipient: str = "lily") -> str:
    req = api(sender).ok("POST", "/requests", {"recipient_id": uid(recipient)}, status=201)
    return str(api(recipient).ok("POST", f"/requests/{req['id']}/accept")["id"])


def test_removing_needs_an_explicit_confirmation(api: ApiFactory) -> None:
    sam = api("sam")
    for body in (None, {}, {"confirm": False}, {"confirm": True, "actor_id": uid("lily")}):
        assert sam.error("POST", REMOVE, 422, body)["code"] == "validation_error"
    assert sam.ok("GET", f"/connections/{CONN}")["id"] == CONN


@pytest.mark.parametrize("outsider", ["mei", "ada", "felix", "olivia"])
def test_only_a_member_of_the_pair_can_remove_it(api: ApiFactory, outsider: str) -> None:
    body = api(outsider).error("POST", REMOVE, 404, YES)
    missing = api(outsider).error("POST", f"/connections/{uid('nothing')}/remove", 404, YES)
    assert (body["code"], body["message"]) == (missing["code"], missing["message"])
    assert count(ConnectionRow, ConnectionRow.ended_at.is_(None)) == 1


def test_ac026_the_pair_loses_every_shared_view_at_once(api: ApiFactory) -> None:
    sam, lily = api("sam"), api("lily")
    lily.ok("PUT", f"/contact-shares/{CONN}", {"share": True})
    assert sam.ok("GET", f"/connections/{CONN}")["their_contact"]["email"]
    assert sam.ok("POST", REMOVE, YES, status=204) is None
    for who in (sam, lily):
        assert who.ok("GET", "/connections") == []
        assert "example.test" not in json.dumps(who.ok("GET", "/connections"))
        who.error("GET", f"/connections/{CONN}", 404)
        who.error("PUT", f"/contact-shares/{CONN}", 404, {"share": True})
        who.error("POST", f"/connections/{CONN}/catch-ups", 404, {"on_date": "2026-01-01"})
        who.error("POST", REMOVE, 404, YES)
        inbox = who.ok("GET", "/requests")  # no message of any kind is sent
        assert inbox["incoming"] == [] and not [
            r for r in inbox["outgoing"] if r["person"]["display_name"] in ("Sam", "Lily")
        ]
    card = {p["display_name"]: p for p in sam.ok("GET", "/directory")["people"]}["Lily"]
    assert card["relationship"]["status"] == "none"
    assert count(ContactShare) == 0


def test_ac026_the_removers_journal_goes_and_the_others_stays(api: ApiFactory) -> None:
    put_journal("sam")
    put_journal("lily")
    api("sam").ok("POST", REMOVE, YES, status=204)
    sam, lily = UUID(uid("sam")), UUID(uid("lily"))
    assert count(JournalNote, JournalNote.author_id == sam) == 0
    assert count(JournalItem, JournalItem.author_id == sam) == 0
    assert count(JournalNote, JournalNote.author_id == lily) == 1
    assert count(JournalItem, JournalItem.author_id == lily) == 1
    assert count(PrepConsent) == 0  # both sides


def test_the_removers_notes_about_other_people_are_untouched(api: ApiFactory) -> None:
    other = reconnect(api, "sam", "mei")
    put_journal("sam")
    put_journal("sam", other)
    api("sam").ok("POST", REMOVE, YES, status=204)
    with new_session() as db:
        assert {str(i) for i in db.scalars(select(JournalNote.connection_id))} == {other}


def test_catch_ups_of_the_remover_are_kept_for_counts_only(api: ApiFactory) -> None:
    with new_session() as db:
        db.execute(delete(CatchUpRow))
        db.commit()
    for who in ("sam", "lily"):
        body = {"on_date": "2026-01-20", "rating": 5}
        api(who).ok("POST", f"/connections/{CONN}/catch-ups", body, 201)
    api("sam").ok("POST", REMOVE, YES, status=204)
    with new_session() as db:
        conn = db.get(ConnectionRow, UUID(CONN))
        rows = {r.author_id: r for r in db.scalars(select(CatchUpRow))}
        assert conn is not None
        mine, theirs = rows[UUID(uid("sam"))], rows[UUID(uid("lily"))]
        assert mine.on_date is mine.rating is None
        # says nothing about when, or who ended it
        assert mine.created_at == mine.updated_at == conn.created_at
        assert (theirs.rating, theirs.on_date) == (5, date(2026, 1, 20))


def test_removal_and_reconnecting_never_change_past_funnel_counts(api: ApiFactory) -> None:
    api("lily").ok("POST", f"/connections/{CONN}/catch-ups", {"on_date": "2026-01-01"}, 201)
    before = funnel(api)
    assert before["first_catch_ups"] == (1, 1)
    api("sam").ok("POST", REMOVE, YES, status=204)
    assert funnel(api) == before
    again = reconnect(api)
    api("lily").ok("POST", f"/connections/{again}/catch-ups", {"on_date": "2026-01-02"}, 201)
    after = funnel(api)
    assert after["first_catch_ups"] == (1, 1)  # one pair, met once and connected once
    # Lily has now logged two with Sam over both connections: the pair's second, once.
    assert (before["second_catch_ups"], after["second_catch_ups"]) == ((0, 1), (1, 1))


def test_a_reconnected_pair_starts_clean_on_a_new_row(api: ApiFactory) -> None:
    put_journal("sam")
    put_journal("lily")
    api("sam").ok("POST", REMOVE, YES, status=204)
    again = reconnect(api)
    assert again != CONN
    fresh = api("sam").ok("GET", f"/connections/{again}")
    assert fresh["contact_sharing"] == {"mine": False, "theirs": False}
    assert fresh["catch_ups"] == []
    api("sam").error("GET", f"/connections/{CONN}", 404)
    with new_session() as db:
        kept = db.scalars(select(JournalNote)).all()
        assert [(str(n.connection_id), str(n.author_id)) for n in kept] == [(CONN, uid("lily"))]


def test_an_old_declined_request_does_not_stop_a_new_one(api: ApiFactory) -> None:
    """Lily once declined Sam and later connected with them. After an end, Sam's new request must
    reach Lily (US-027 AC7), not be swallowed by the stale declined row (OQ-06 reuse)."""
    with new_session() as db:
        db.add(ConnectionRequestRow(sender_id=UUID(uid("sam")), recipient_id=UUID(uid("lily")),
                                    status="declined"))  # fmt: skip
        db.commit()
    api("lily").ok("POST", REMOVE, YES, status=204)
    api("sam").ok("POST", "/requests", {"recipient_id": uid("lily")}, status=201)
    incoming = api("lily").ok("GET", "/requests")["incoming"]
    assert [r["person"]["display_name"] for r in incoming] == ["Sam"]


def test_the_remover_is_not_stored(api: ApiFactory) -> None:
    api("sam").ok("POST", REMOVE, YES, status=204)
    with new_session() as db:
        row = db.execute(select(ConnectionRow.__table__)).mappings().one()
    assert set(row) == {"id", "user_a", "user_b", "request_id", "created_at", "ended_at"}


def test_all_or_nothing_when_a_step_fails(api: ApiFactory, monkeypatch: pytest.MonkeyPatch) -> None:
    put_journal("sam")

    def boom(*_a: object, **_k: object) -> None:
        raise RuntimeError("late failure")

    monkeypatch.setattr(connections, "_close_open_requests", boom)
    who = actor("sam")
    with new_session() as db, pytest.raises(RuntimeError):
        connections.end(db, who, UUID(CONN))
        db.commit()
    assert count(ConnectionRow, ConnectionRow.ended_at.is_(None)) == 1
    assert count(JournalNote) == 1 and count(ContactShare) == 1


@pytest.mark.parametrize(
    ("method", "path", "body"),
    [
        ("POST", f"/connections/{CONN}/notes", {"text": "Written while it ends"}),
        ("POST", f"/connections/{CONN}/items", {"text": "Written while it ends"}),
        ("PUT", f"/contact-shares/{CONN}", {"share": True}),
        ("POST", f"/connections/{CONN}/catch-ups", {"on_date": "2026-01-01", "rating": 5}),
        ("POST", REMOVE, YES),
    ],
)
def test_a_write_that_races_the_removal_is_refused(
    api: ApiFactory, method: str, path: str, body: dict[str, object]
) -> None:
    """The write arrives while the removal holds the row lock: it waits, then gets not-found."""
    lily, who, out = api("lily"), actor("sam"), []
    with new_session() as db:
        connections.end(db, who, UUID(CONN))
        t = threading.Thread(target=lambda: out.append(lily.http.request(method, path, json=body)))
        t.start()
        t.join(0.5)
        assert t.is_alive(), "the write did not wait for the removal"
        db.commit()
    t.join(10)
    assert out[0].status_code == 404
    assert count(JournalNote) == count(JournalItem) == count(ContactShare) == 0


def test_a_note_saved_just_before_the_removal_is_deleted_by_it(api: ApiFactory) -> None:
    """The other order: the remover's own write holds the lock, so the removal waits for it."""
    from app.services import policy

    sam, who, out = api("sam"), actor("sam"), []
    with new_session() as db:
        policy.connection_for_member(db, UUID(CONN), who.id, lock=True)
        db.add(JournalNote(author_id=who.id, connection_id=UUID(CONN), body_enc=b"x", key_id=1))
        db.flush()
        t = threading.Thread(target=lambda: out.append(sam.post(REMOVE, YES)))
        t.start()
        t.join(0.5)
        assert t.is_alive(), "the removal did not wait for the write"
        db.commit()
    t.join(10)
    assert out[0].status_code == 204
    assert count(JournalNote) == 0


def test_a_blocked_pair_can_still_be_ended_and_reveals_nothing(api: ApiFactory) -> None:
    api("lily").ok("POST", "/blocks", {"user_id": uid("sam")}, status=201)
    assert api("sam").ok("POST", REMOVE, YES, status=204) is None
    assert api("sam").ok("GET", "/connections") == []
