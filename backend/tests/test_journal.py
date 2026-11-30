"""US-026, US-027 AC3 and AC5 to AC7: notes, open items, limits, past connections, hiding."""

import json
from collections.abc import Callable
from uuid import UUID

import pytest
from sqlalchemy import select, text, update

from app import crypto
from app.db.models import JournalItem, JournalNote
from app.db.session import new_session
from app.services import journal as service
from tests.helpers import Api, uid

ApiFactory = Callable[..., Api]
CONN = uid("conn-sam-lily")
BASE = f"/connections/{CONN}"
PAGE = f"{BASE}/journal"


def add(c: Api, kind: str, value: str) -> str:
    return str(c.ok("POST", f"{BASE}/{kind}", {"text": value}, 201)["id"])


def end(api: ApiFactory, who: str) -> None:
    api(who).ok("POST", f"{BASE}/remove", {"confirm": True}, status=204)


def counts(c: Api) -> dict[str, int]:
    out: dict[str, int] = c.ok("GET", "/connections")[0]["journal"]
    return out


def test_notes_are_saved_edited_and_deleted_newest_first(api: ApiFactory) -> None:
    sam = api("sam")
    first, second = (
        add(sam, "notes", "  First\nline two  "),
        add(sam, "notes", "二 <b>not html</b>"),
    )
    notes = api("sam").ok("GET", PAGE)["notes"]  # a new sign-in
    assert [n["text"] for n in notes] == ["二 <b>not html</b>", "First\nline two"]
    assert all(n["edited_at"] is None and not n["unreadable"] for n in notes)
    edited = sam.ok("PUT", f"{BASE}/notes/{first}", {"text": "Changed"})
    assert edited["text"] == "Changed" and edited["edited_at"] > edited["created_at"]
    sam.ok("DELETE", f"{BASE}/notes/{second}", status=204)
    assert [n["text"] for n in sam.ok("GET", PAGE)["notes"]] == ["Changed"]
    sam.error("DELETE", f"{BASE}/notes/{second}", 404)
    with new_session() as db:  # a hard delete
        assert len(db.scalars(select(JournalNote)).all()) == 1


def test_items_are_completed_reopened_and_deleted(api: ApiFactory) -> None:
    sam = api("sam")
    a, b = add(sam, "items", "Send the contact"), add(sam, "items", "Introduce Grace")
    done = sam.ok("PUT", f"{BASE}/items/{a}", {"text": "Send the contact", "done": True})
    assert done["done"] and done["done_at"] and done["edited_at"] is None  # ticking is no edit
    items = sam.ok("GET", PAGE)["items"]
    assert [(i["id"], i["done"]) for i in items] == [(b, False), (a, True)]
    back = sam.ok("PUT", f"{BASE}/items/{a}", {"text": "Send it", "done": False})
    assert (back["text"], back["done"], back["done_at"]) == ("Send it", False, None)
    sam.ok("DELETE", f"{BASE}/items/{a}", status=204)
    assert [i["id"] for i in sam.ok("GET", PAGE)["items"]] == [b]


def test_limits_are_enforced_on_the_server_with_a_plain_message(
    api: ApiFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    sam = api("sam")
    note = add(sam, "notes", "x" * 4000)
    for method, path in (("POST", f"{BASE}/notes"), ("PUT", f"{BASE}/notes/{note}")):
        err = sam.error(method, path, 422, {"text": "x" * 4112})
        assert (err["code"], err["message"]) == (
            "note_too_long", "Keep it under 4,000 characters: 4,112 now."
        )  # fmt: skip
    assert sam.ok("GET", PAGE)["notes"][0]["text"] == "x" * 4000
    item = add(sam, "items", "y" * 280)
    assert sam.error("POST", f"{BASE}/items", 422, {"text": "y" * 281})["code"] == "item_too_long"
    sam.error("PUT", f"{BASE}/items/{item}", 422, {"text": "y" * 281, "done": True})
    for blank in ("", "   ", "\n"):
        assert sam.error("POST", f"{BASE}/notes", 422, {"text": blank})["code"]
    monkeypatch.setattr(service, "NOTES_PER_CONNECTION", 2)
    add(sam, "notes", "second")
    err = sam.error("POST", f"{BASE}/notes", 409, {"text": "third"})
    assert (err["code"], err["message"]) == (
        "note_limit", "You've reached 2 notes about Lily. Delete one to add another."
    )  # fmt: skip
    sam.ok("DELETE", f"{BASE}/notes/{note}", status=204)
    add(sam, "notes", "third")


def test_the_51st_open_item_is_refused_and_done_items_do_not_count(api: ApiFactory) -> None:
    sam = api("sam")
    ids = [add(sam, "items", f"item {n}") for n in range(50)]
    err = sam.error("POST", f"{BASE}/items", 409, {"text": "one more"})
    assert (err["code"], err["message"]) == (
        "item_limit", "You have 50 open items with Lily. Finish or delete one first."
    )  # fmt: skip
    sam.ok("PUT", f"{BASE}/items/{ids[0]}", {"text": "item 0", "done": True})
    add(sam, "items", "one more")
    reopen = {"text": "item 0", "done": False}  # reopening counts too
    assert sam.error("PUT", f"{BASE}/items/{ids[0]}", 409, reopen)["code"] == "item_limit"
    sam.ok("PUT", f"{BASE}/items/{ids[1]}", {"text": "an edit of an open one", "done": False})
    assert counts(sam) == {"notes": 0, "open_items": 50, "done_items": 1}


def test_notes_only_about_someone_i_am_connected_with(api: ApiFactory) -> None:
    api("sam").error("POST", f"/connections/{uid('mei')}/notes", 404, {"text": "x"})
    api("sam").error("POST", f"/connections/{uid('req-ravi-mei')}/notes", 404, {"text": "x"})


def test_counts_come_with_the_connections_without_decrypting(
    api: ApiFactory, monkeypatch: pytest.MonkeyPatch
) -> None:
    sam = api("sam")
    assert counts(sam) == {"notes": 0, "open_items": 0, "done_items": 0}
    add(sam, "notes", "n"), add(sam, "notes", "n2"), add(sam, "items", "i")
    done = add(sam, "items", "j")
    sam.ok("PUT", f"{BASE}/items/{done}", {"text": "j", "done": True})

    def refuse(*_a: object) -> str:
        raise AssertionError("decrypted")

    monkeypatch.setattr(crypto, "unseal", refuse)
    assert counts(sam) == {"notes": 2, "open_items": 1, "done_items": 1}
    assert sam.ok("GET", BASE)["journal"] == {"notes": 2, "open_items": 1, "done_items": 1}
    assert counts(api("lily")) == {"notes": 0, "open_items": 0, "done_items": 0}


def test_cr019_the_database_holds_no_plaintext(api: ApiFactory) -> None:
    sam = api("sam")
    note = add(sam, "notes", "canary-plaintext 茶")
    add(sam, "items", "canary-plaintext item")
    sam.ok("PUT", f"{BASE}/notes/{note}", {"text": "canary-plaintext again"})
    with new_session() as db:
        tables = db.scalars(text("select tablename from pg_tables where schemaname='public'"))
        for table in tables.all():
            dump = db.execute(text(f'select t::text from "{table}" t')).scalars().all()
            raw = " ".join(str(r) for r in dump)
            assert "canary" not in raw and b"canary".hex() not in raw, table
        rows = [*db.scalars(select(JournalNote)), *db.scalars(select(JournalItem))]
        assert len(rows) == 2 and all(r.key_id == 1 for r in rows)


def test_an_unreadable_row_is_shown_as_such_and_can_only_be_deleted(api: ApiFactory) -> None:
    """Includes a ciphertext moved between rows, which the associated data refuses."""
    sam = api("sam")
    good, bad = add(sam, "notes", "good"), add(sam, "notes", "bad")
    item = add(sam, "items", "item")
    with new_session() as db:
        moved = db.get(JournalNote, UUID(good))
        assert moved is not None
        db.execute(update(JournalNote).where(JournalNote.id == UUID(bad))
                   .values(body_enc=moved.body_enc))  # fmt: skip
        db.execute(update(JournalItem).values(key_id=99))
        db.commit()
    page = sam.ok("GET", PAGE)
    assert {n["id"]: (n["text"], n["unreadable"]) for n in page["notes"]} == {
        good: ("good", False), bad: (None, True)
    }  # fmt: skip
    assert page["items"][0]["unreadable"] is True
    assert sam.error("PUT", f"{BASE}/notes/{bad}", 409, {"text": "x"})["code"] == "unreadable"
    assert sam.error("PUT", f"{BASE}/items/{item}", 409, {"text": "x", "done": True})
    sam.ok("DELETE", f"{BASE}/notes/{bad}", status=204)
    sam.ok("DELETE", f"{BASE}/items/{item}", status=204)


def test_past_connections_are_read_only_with_name_and_dates_only(api: ApiFactory) -> None:
    sam, lily = api("sam"), api("lily")
    add(sam, "notes", "Sam's note")
    kept = add(lily, "notes", "Lily's note")
    item = add(lily, "items", "Lily's item")
    assert lily.ok("GET", "/journal/past") == []
    end(api, "sam")
    assert sam.ok("GET", "/journal/past") == []  # the remover sees no trace
    (entry,) = lily.ok("GET", "/journal/past")
    assert set(entry) == {"connection_id", "display_name", "connected_at", "ended_at", "notes",
                          "items"}  # fmt: skip
    assert entry["display_name"] == "Sam"
    assert entry["notes"][0]["text"] == "Lily's note" and entry["items"][0]["done"] is False
    assert uid("sam") not in json.dumps(entry)  # no link to a profile
    lily.error("PUT", f"{BASE}/notes/{kept}", 404, {"text": "changed"})
    lily.error("PUT", f"{BASE}/items/{item}", 404, {"text": "x", "done": True})
    lily.error("POST", f"{BASE}/notes", 404, {"text": "new"})
    lily.error("GET", f"{BASE}/prep", 404)
    lily.ok("DELETE", f"{BASE}/notes/{kept}", status=204)
    assert len(lily.ok("GET", "/journal/past")) == 1
    lily.ok("DELETE", f"/journal/past/{CONN}", status=204)
    assert lily.ok("GET", "/journal/past") == []
    lily.error("DELETE", f"/journal/past/{CONN}", 404)


def test_an_active_connection_cannot_be_cleared_as_past(api: ApiFactory) -> None:
    sam = api("sam")
    add(sam, "notes", "n")
    sam.error("DELETE", f"/journal/past/{CONN}", 404)
    assert counts(sam)["notes"] == 1


def test_us027_ac7_kept_notes_stay_past_after_reconnecting(api: ApiFactory) -> None:
    sam, lily = api("sam"), api("lily")
    add(sam, "notes", "Sam's"), add(lily, "notes", "Lily's")
    end(api, "sam")
    req = sam.ok("POST", "/requests", {"recipient_id": uid("lily")}, status=201)
    again = lily.ok("POST", f"/requests/{req['id']}/accept")["id"]
    for who in (sam, lily):
        page = who.ok("GET", f"/connections/{again}/journal")
        assert page["notes"] == [] and page["totals"] == {"notes": 0, "items": 0}
    assert [e["connection_id"] for e in lily.ok("GET", "/journal/past")] == [CONN]
    assert sam.ok("GET", "/journal/past") == []


def test_ac027_blocking_hides_and_unblocking_restores(api: ApiFactory) -> None:
    sam = api("sam")
    note, item = add(sam, "notes", "hidden note"), add(sam, "items", "hidden item")
    sam.ok("POST", "/blocks", {"user_id": uid("lily")}, status=201)
    page = sam.ok("GET", PAGE)
    assert page["hidden_by_my_block"] and page["notes"] == page["items"] == []
    assert page["totals"] == {"notes": 1, "items": 1}  # for the end-connection warning
    assert counts(sam) == {"notes": 0, "open_items": 0, "done_items": 0}
    for method, path, body in (
        ("POST", f"{BASE}/notes", {"text": "x"}),
        ("POST", f"{BASE}/items", {"text": "x"}),
        ("PUT", f"{BASE}/notes/{note}", {"text": "x"}),
        ("PUT", f"{BASE}/items/{item}", {"text": "x", "done": True}),
        ("GET", f"{BASE}/prep", None),
    ):
        err = sam.error(method, path, 409, body)
        assert err["code"] == "blocked_by_you" and "Lily" in err["message"], path
    assert sam.delete(f"/blocks/{uid('lily')}").status_code == 204
    assert [n["text"] for n in sam.ok("GET", PAGE)["notes"]] == ["hidden note"]
    # deleting one's own row always works (MD-026)
    sam.ok("POST", "/blocks", {"user_id": uid("lily")}, status=201)
    sam.ok("DELETE", f"{BASE}/notes/{note}", status=204)


def test_ac027_past_notes_about_someone_i_blocked_are_hidden_too(api: ApiFactory) -> None:
    lily = api("lily")
    add(lily, "notes", "kept")
    end(api, "sam")
    lily.ok("POST", "/blocks", {"user_id": uid("sam")}, status=201)
    assert lily.ok("GET", "/journal/past") == []
    lily.delete(f"/blocks/{uid('sam')}")
    assert len(lily.ok("GET", "/journal/past")) == 1


def test_ac027_being_blocked_changes_nothing_in_the_journal(api: ApiFactory) -> None:
    sam = api("sam")
    add(sam, "notes", "n"), add(sam, "items", "i")
    paths = (PAGE, "/journal/past", "/journal/reflection", f"{BASE}/prep")
    before = {p: sam.ok("GET", p) for p in paths}
    listed = sam.ok("GET", "/connections")[0]["journal"]
    api("lily").ok("POST", "/blocks", {"user_id": uid("sam")}, status=201)
    assert {p: sam.ok("GET", p) for p in paths} == before
    assert sam.ok("GET", "/connections")[0]["journal"] == listed
    add(sam, "notes", "still writing")


def test_the_remover_count_totals_are_exact(api: ApiFactory) -> None:
    sam = api("sam")
    add(sam, "notes", "n")
    done = add(sam, "items", "i")
    sam.ok("PUT", f"{BASE}/items/{done}", {"text": "i", "done": True})
    assert sam.ok("GET", PAGE)["totals"] == {"notes": 1, "items": 1}
