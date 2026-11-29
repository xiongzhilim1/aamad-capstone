"""US-028 (template card), US-029 (reflection) and US-030 (export, CR-022)."""

import json
from collections.abc import Callable
from uuid import UUID

import pytest
from sqlalchemy import func, select

from app.db.models import (
    ConnectionRequestRow,
    ConnectionRow,
    FollowUpReportRow,
    JournalExportLog,
    JournalNote,
    User,
)
from app.db.session import new_session
from app.domain import vocab
from app.main import app
from app.services import journal_export, prep_card
from app.settings import get_settings
from tests.helpers import Api, uid

ApiFactory = Callable[..., Api]
CONN = uid("conn-sam-lily")
BASE = f"/connections/{CONN}"
YES = {"confirm": True}


def connect(a: str, b: str) -> str:
    """A connection made directly in the database, so any two personas can be paired."""
    with new_session() as db:
        req = ConnectionRequestRow(sender_id=UUID(uid(a)), recipient_id=UUID(uid(b)),
                                   status="accepted")  # fmt: skip
        db.add(req)
        db.flush()
        x, y = sorted((UUID(uid(a)), UUID(uid(b))))
        conn = ConnectionRow(user_a=x, user_b=y, request_id=req.id)
        db.add(conn)
        db.commit()
        return str(conn.id)


def add(c: Api, kind: str, value: str, conn: str = CONN) -> str:
    return str(c.ok("POST", f"/connections/{conn}/{kind}", {"text": value}, 201)["id"])


def sections(c: Api, conn: str = CONN) -> dict[str, list[dict[str, object]]]:
    card = c.ok("GET", f"/connections/{conn}/prep")
    return {s["key"]: s["entries"] for s in card["sections"]}


def export(c: Api, fmt: str = "json") -> str:
    r = c.post("/journal/export", {"format": fmt, **YES})
    assert r.status_code == 200, r.text
    return str(r.text)


# --- prep card -------------------------------------------------------------------------


def test_us028_card_with_nothing_written(api: ApiFactory) -> None:
    card = api("lily").ok("GET", f"{BASE}/prep")  # Lily has reported nothing
    assert card["mode"] == "template" and card["title"] == "Before you meet Sam"
    assert [s["key"] for s in card["sections"]] == ["last_time", "questions"]
    last = card["sections"][0]["entries"][0]["text"]
    assert last.startswith("You connected on ") and last.endswith("reported a meet-up yet.")
    assert card["sections"][1]["entries"][-1]["text"] == prep_card.LAST_QUESTION
    assert card["empty_note"] == "Nothing noted yet. Write a line after you meet."
    assert card["used"] == {"notes": 0, "items": 0, "cut": False}
    assert "fallback" not in card


def test_us028_card_quotes_notes_lists_items_and_marks_both(api: ApiFactory) -> None:
    sam = api("sam")
    long = "長い " + "x" * 400
    for text in ("oldest", "second", "third"):
        add(sam, "notes", text)
    cut_id = add(sam, "notes", long)
    for n in range(8):
        add(sam, "items", f"item {n}")
    done = add(sam, "items", "finished")
    sam.ok("PUT", f"{BASE}/items/{done}", {"text": "finished", "done": True})
    card = sam.ok("GET", f"{BASE}/prep")
    by = {s["key"]: s for s in card["sections"]}
    assert list(by) == ["last_time", "notes", "open_items", "questions"]
    assert by["last_time"]["entries"][0]["text"] == "You met, and rated it 4 of 5."
    quotes = by["notes"]["entries"]
    assert [q["text"] for q in quotes[1:]] == ["third", "second"]  # newest three
    assert quotes[0]["note_id"] == cut_id and quotes[0]["cut"] is True
    assert quotes[0]["text"] == long[:220] + "…" and quotes[0]["noted_at"]
    assert {q["label"] for q in quotes} == {"From your note"}
    assert [e["text"] for e in by["open_items"]["entries"]] == [f"item {n}" for n in range(5)]
    assert by["open_items"]["more"] == 3 and "finished" not in json.dumps(card)
    asked = by["questions"]["entries"]
    assert len(asked) == 4 and asked[-1]["text"] == prep_card.LAST_QUESTION
    assert [(q["text"], q["label"]) for q in asked[:2]] == [
        ("Did this happen: item 0", "From your open items"),
        ("Did this happen: item 1", "From your open items"),
    ]
    assert asked[2]["label"] is None  # from a public profile field, so not the author's own
    assert card["used"] == {"notes": 3, "items": 5, "cut": True} and card["empty_note"] is None


def test_us028_ac4_nothing_from_the_other_persons_check_ins(api: ApiFactory) -> None:
    """Lily reports dates and a rating; Sam, who has no second report, must not see any of it."""
    with new_session() as db:
        for row in db.scalars(select(FollowUpReportRow)):
            db.delete(row)
        db.commit()
    before = api("sam").ok("GET", f"{BASE}/prep")
    body = {"met": True, "period_start": "2026-03-07", "period_end": "2026-03-08", "usefulness": 1}
    for number in (1, 2):
        api("lily").ok("PUT", f"{BASE}/follow-ups/{number}", body)
    assert api("sam").ok("GET", f"{BASE}/prep") == before
    # the form itself is unchanged by this slice (OQ-A14)
    shown = api("sam").ok("GET", BASE)["follow_ups"][0]
    assert (shown["met"], shown["period_start"], shown["usefulness"]) == (True, "2026-03-07", None)


def test_us028_uses_only_what_the_connection_page_shows(api: ApiFactory) -> None:
    """Mei keeps challenges Private: matching, so no question may come from them."""
    conn = connect("sam", "mei")
    card = json.dumps(api("sam").ok("GET", f"/connections/{conn}/prep"))
    for value in ("cash flow", "pricing", "example.test"):
        assert value not in card
    other = connect("sam", "dee")  # Dee's challenges are public
    texts = [e["text"] for e in sections(api("sam"), other)["questions"]]
    assert "How is managing cash flow going?" in texts and len(texts) <= 4


def test_us028_works_with_ai_switched_off(api: ApiFactory, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(get_settings(), "ai_spend_cap_usd", 0.0)
    monkeypatch.setattr(get_settings(), "anthropic_api_key", "")
    add(api("sam"), "notes", "n")
    assert api("sam").ok("GET", f"{BASE}/prep")["mode"] == "template"


def test_us028_reports_a_meet_up_that_did_not_happen(api: ApiFactory) -> None:
    sam = api("sam")
    sam.ok("PUT", f"{BASE}/follow-ups/2", {"met": False})
    assert sections(sam)["last_time"][0]["text"] == "You reported that you didn't meet."


def test_every_vocabulary_value_has_a_question() -> None:
    assert set(prep_card.CHALLENGE_QUESTIONS) == {c.value for c in vocab.Challenge}
    assert set(prep_card.LOOKING_FOR_QUESTIONS) == {v.value for v in vocab.LookingFor}


# --- reflection ------------------------------------------------------------------------


def test_us029_counts_my_own_ratings_only(api: ApiFactory) -> None:
    sam = api("sam")
    mei, ken = connect("sam", "mei"), connect("sam", "ken")
    sam.ok("PUT", f"/connections/{mei}/follow-ups/1", {"met": True, "usefulness": 5})
    sam.ok("PUT", f"/connections/{ken}/follow-ups/1", {"met": False, "usefulness": 1})
    api("lily").ok("PUT", f"{BASE}/follow-ups/2", {"met": True, "usefulness": 1})  # not Sam's
    add(sam, "items", "open")
    out = sam.ok("GET", "/journal/reflection")
    assert (out["ratings"], out["check_ins"], out["times_met"]) == (3, 3, 2)
    assert out["average_rating"] == 3.3 and out["open_items"] == 1
    assert len(out["often_care_about"]) <= 2
    liked = api("sam").ok("GET", "/directory")["people"]
    public = {t for p in liked if p["display_name"] in ("Mei", "Lily") for t in p["interests"]}
    assert {t["value"] for t in out["often_care_about"]} <= public
    text = json.dumps(out)
    assert not [n for n in ("Mei", "Ken", "Lily") if n in text]  # names no one


def test_us029_the_most_common_public_interests_win(api: ApiFactory) -> None:
    sam = api("sam")
    with new_session() as db:
        for row in db.scalars(select(FollowUpReportRow)):
            db.delete(row)
        db.commit()
    for other in ("mei", "ravi", "dee"):
        conn = connect("sam", other)
        sam.ok("PUT", f"/connections/{conn}/follow-ups/1", {"met": True, "usefulness": 4})
    people = {p["display_name"]: p for p in sam.ok("GET", "/directory")["people"]}
    tally: dict[str, int] = {}
    for n in ("Mei", "Ravi", "Dee"):
        for t in people[n]["interests"]:
            tally[t] = tally.get(t, 0) + 1
    shown = [t["value"] for t in sam.ok("GET", "/journal/reflection")["often_care_about"]]
    assert len(shown) == 2 and tally[shown[0]] == max(tally.values())
    assert min(tally[t] for t in shown) >= max(c for t, c in tally.items() if t not in shown)


def test_us029_private_interests_never_count(api: ApiFactory) -> None:
    sam = api("sam")
    profile = api("lily").ok("GET", "/me/profile")
    keep = {k: v for k, v in profile.items()
            if k not in ("directory_listed", "onboarding_completed", "updated_at")}  # fmt: skip
    keep["visibility"] = {**profile["visibility"], "interests": "matching_only"}
    assert sam.ok("GET", "/journal/reflection")["often_care_about"]
    api("lily").ok("PUT", "/me/profile", keep)
    assert sam.ok("GET", "/journal/reflection")["often_care_about"] == []


def test_us029_without_ratings_and_without_blocked_or_past_people(api: ApiFactory) -> None:
    empty = api("lily").ok("GET", "/journal/reflection")
    assert empty["ratings"] == 0 and empty["average_rating"] is None
    sam = api("sam")
    assert sam.ok("GET", "/journal/reflection")["ratings"] == 1
    sam.ok("POST", "/blocks", {"user_id": uid("lily")}, status=201)
    assert sam.ok("GET", "/journal/reflection")["ratings"] == 0
    sam.delete(f"/blocks/{uid('lily')}")
    assert sam.ok("GET", "/journal/reflection")["ratings"] == 1
    api("lily").ok("POST", f"{BASE}/remove", YES, status=204)
    assert sam.ok("GET", "/journal/reflection")["ratings"] == 0


# --- export ----------------------------------------------------------------------------


def test_ac028_json_holds_exactly_the_allowed_fields(api: ApiFactory) -> None:
    sam, lily = api("sam"), api("lily")
    sam.ok("PUT", f"/contact-shares/{CONN}", {"share": True})
    lily.ok("PUT", f"/contact-shares/{CONN}", {"share": True})  # contacts are visible in the app
    lily.ok("PUT", f"{BASE}/follow-ups/1", {"met": True, "usefulness": 2})
    lily.ok("PUT", f"{BASE}/follow-ups/2", {"met": True, "usefulness": 2})
    add(lily, "notes", "lily-only-note")
    add(sam, "notes", "Sam's note")
    add(sam, "items", "Sam's item")
    data = json.loads(export(sam))
    assert set(data) == {"exported_at", "connections"}
    (c,) = data["connections"]
    assert set(c) == {"display_name", "connected_at", "ended_at", "notes", "items", "check_ins"}
    assert c["display_name"] == "Lily" and c["ended_at"] is None
    (note,), (item,), (check,) = c["notes"], c["items"], c["check_ins"]
    assert set(note) == {"text", "unreadable", "created_at", "edited_at"}
    assert set(item) == {*note, "done", "done_at"}
    assert check == {"number": 1, "met": True, "period_start": None, "period_end": None,
                     "rating": 4}  # fmt: skip
    for fmt in ("json", "md"):
        text = export(sam, fmt)
        for forbidden in ("example.test", "WhatsApp", "lily-only", uid("sam"), uid("lily"), CONN,
                          "Christian", "matching"):  # fmt: skip
            assert forbidden not in text, (fmt, forbidden)


def test_markdown_holds_the_same_content(api: ApiFactory) -> None:
    sam = api("sam")
    add(sam, "notes", "Line one\n# not a heading")
    item = add(sam, "items", "Send it")
    sam.ok("PUT", f"{BASE}/items/{item}", {"text": "Send it", "done": True})
    with new_session() as db:
        lily = db.get(User, UUID(uid("lily")))
        assert lily is not None
        lily.display_name = "Lily [x](http://evil.example) <b>"
        db.commit()
    text = export(sam, "md")
    assert "> Line one\n> # not a heading" in text and "- [x] Send it (" in text
    assert "- Check-in 1: you met, rated 4 of 5" in text
    assert "## Lily \\[x\\](http://evil.example) \\<b\\>" in text


def test_export_is_a_no_store_attachment_and_logs_no_content(api: ApiFactory) -> None:
    sam = api("sam")
    add(sam, "notes", "Sam's note")
    for fmt, media in (("md", "text/markdown"), ("json", "application/json")):
        r = sam.post("/journal/export", {"format": fmt, **YES})
        assert r.headers["cache-control"] == "no-store"
        assert r.headers["content-type"].startswith(media)
        assert r.headers["content-disposition"].startswith('attachment; filename="my-journal-')
    with new_session() as db:
        rows = db.execute(select(JournalExportLog.__table__)).mappings().all()
    assert [(str(r["actor_id"]), r["format"]) for r in rows] == [
        (uid("sam"), "md"), (uid("sam"), "json")
    ]  # fmt: skip
    assert set(rows[0]) == {"id", "actor_id", "format", "created_at"}


@pytest.mark.parametrize(
    "body",
    [{"format": "md"}, {"format": "md", "confirm": False}, {"format": "pdf", "confirm": True},
     {"format": "md", "confirm": True, "actor_id": uid("sam")}],
)  # fmt: skip
def test_the_warning_is_confirmed_first(api: ApiFactory, body: dict[str, object]) -> None:
    add(api("sam"), "notes", "n")
    api("sam").error("POST", "/journal/export", 422, body)
    with new_session() as db:
        assert db.scalar(select(func.count()).select_from(JournalExportLog)) == 0


def test_no_log_row_no_file(api: ApiFactory, monkeypatch: pytest.MonkeyPatch) -> None:
    sam = api("sam")
    add(sam, "notes", "Sam's note")

    def broken(**_kw: object) -> JournalExportLog:
        return JournalExportLog(actor_id=UUID(uid("sam")), format="bad")  # violates the check

    monkeypatch.setattr(journal_export, "JournalExportLog", broken)
    r = sam.post("/journal/export", {"format": "md", **YES})
    assert r.status_code == 500 and "Sam's note" not in r.text


def test_nothing_to_export(api: ApiFactory) -> None:
    err = api("lily").error("POST", "/journal/export", 409, {"format": "md", **YES})
    assert (err["code"], err["message"]) == ("nothing_to_export", "There's nothing to export yet.")


def test_export_includes_kept_past_notes_and_leaves_out_blocked_people(api: ApiFactory) -> None:
    sam, lily = api("sam"), api("lily")
    add(lily, "notes", "kept")
    lily.ok("PUT", f"{BASE}/follow-ups/1", {"met": True, "usefulness": 5})
    sam.ok("POST", f"{BASE}/remove", YES, status=204)
    (c,) = json.loads(export(lily))["connections"]
    assert c["ended_at"] and c["notes"][0]["text"] == "kept" and c["check_ins"][0]["rating"] == 5
    # the remover's cleared check-ins are never exported
    assert sam.error("POST", "/journal/export", 409, {"format": "md", **YES})
    lily.ok("POST", "/blocks", {"user_id": uid("sam")}, status=201)
    assert lily.error("POST", "/journal/export", 409, {"format": "md", **YES})
    lily.delete(f"/blocks/{uid('sam')}")
    assert "kept" in export(lily, "md")


def test_export_leaves_out_active_people_i_blocked_only(api: ApiFactory) -> None:
    sam = api("sam")
    conn = connect("sam", "mei")
    add(sam, "notes", "about Lily"), add(sam, "notes", "about Mei", conn)
    sam.ok("POST", "/blocks", {"user_id": uid("mei")}, status=201)
    assert "about Mei" not in export(sam) and "about Lily" in export(sam)
    api("lily").ok("POST", "/blocks", {"user_id": uid("sam")}, status=201)
    assert "about Lily" in export(sam)  # being blocked reveals nothing


def test_a_deleted_note_is_in_no_response_and_no_export(api: ApiFactory) -> None:
    sam = api("sam")
    gone = add(sam, "notes", "gone-note")
    item = add(sam, "items", "gone-item")
    sam.ok("DELETE", f"{BASE}/notes/{gone}", status=204)
    sam.ok("DELETE", f"{BASE}/items/{item}", status=204)
    for path in (f"{BASE}/journal", f"{BASE}/prep", "/connections", "/journal/past"):
        assert "gone-" not in json.dumps(sam.ok("GET", path))
    assert "gone-" not in export(sam) + export(sam, "md")


def test_an_unreadable_note_is_marked_in_the_file(api: ApiFactory) -> None:
    sam = api("sam")
    add(sam, "notes", "n")
    with new_session() as db:
        row = db.scalars(select(JournalNote)).one()
        row.key_id = 99
        db.commit()
    assert json.loads(export(sam))["connections"][0]["notes"][0]["unreadable"] is True
    assert "(This can't be opened.)" in export(sam, "md")


def test_the_export_schema_is_declared() -> None:
    op = app.openapi()["paths"]["/journal/export"]["post"]
    assert set(op["responses"]["200"]["content"]) == {"application/json", "text/markdown"}
    assert "JournalFile" in app.openapi()["components"]["schemas"]
