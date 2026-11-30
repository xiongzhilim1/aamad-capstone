"""CR-018 (AC-024, MN-018): nobody but the author reaches a journal, on any journal route.

Written before the feature. `ROUTES` must equal the routes the app declares with the `journal`
tag, so a new journal route cannot skip these tests.
"""

import json
from collections.abc import Callable

import pytest
from sqlalchemy import select

from app.db.models import JournalItem, JournalNote
from app.db.session import new_session
from app.main import app
from tests.helpers import Api, uid

ApiFactory = Callable[..., Api]
CONN = uid("conn-sam-lily")
SECRET = "zebra-umbrella-note"
ITEM = "zebra-umbrella-item"
OUTSIDERS = ("mei", "ada", "felix", "olivia", "chris", "grace")

# (method, path template, body). Every route in the app tagged `journal`.
ROUTES: list[tuple[str, str, dict[str, object] | None]] = [
    ("GET", "/connections/{connection_id}/journal", None),
    ("POST", "/connections/{connection_id}/notes", {"text": "x"}),
    ("PUT", "/connections/{connection_id}/notes/{note_id}", {"text": "x"}),
    ("DELETE", "/connections/{connection_id}/notes/{note_id}", None),
    ("POST", "/connections/{connection_id}/items", {"text": "x"}),
    ("PUT", "/connections/{connection_id}/items/{item_id}", {"text": "x", "done": True}),
    ("DELETE", "/connections/{connection_id}/items/{item_id}", None),
    ("GET", "/connections/{connection_id}/prep", None),
    ("GET", "/journal/past", None),
    ("DELETE", "/journal/past/{connection_id}", None),
    ("GET", "/journal/reflection", None),
    ("POST", "/journal/export", {"format": "json", "confirm": True}),
]
ONE_CONNECTION = [r for r in ROUTES if "{connection_id}" in r[1]]
ROW = [r for r in ROUTES if "_id}/notes/{" in r[1] or "_id}/items/{" in r[1]]
OWN_ONLY = [r for r in ROUTES if "{connection_id}" not in r[1]]


@pytest.fixture
def written(api: ApiFactory) -> dict[str, str]:
    """Sam writes one note and one item about Lily."""
    sam = api("sam")
    note = sam.ok("POST", f"/connections/{CONN}/notes", {"text": SECRET}, 201)
    item = sam.ok("POST", f"/connections/{CONN}/items", {"text": ITEM}, 201)
    return {"connection_id": CONN, "note_id": note["id"], "item_id": item["id"]}


def still_there(api: ApiFactory) -> None:
    page = api("sam").ok("GET", f"/connections/{CONN}/journal")
    assert [n["text"] for n in page["notes"]] == [SECRET]
    assert [(i["text"], i["done"]) for i in page["items"]] == [(ITEM, False)]


def test_every_journal_route_is_covered() -> None:
    declared = {
        (method.upper(), path)
        for path, item in app.openapi()["paths"].items()
        for method, op in item.items()
        if "journal" in op.get("tags", []) or "journal" in path
    }
    assert declared == {(m, p) for m, p, _ in ROUTES}


def test_no_journal_route_takes_an_author() -> None:
    """The actor is the session, always: no path, query or body field names a person."""
    spec = app.openapi()
    for method, path, _ in ROUTES:
        op = spec["paths"][path][method.lower()]
        params = {p["name"] for p in op.get("parameters", [])}
        assert params <= {"connection_id", "note_id", "item_id"}, path
    for name in ("JournalText", "JournalItemUpdate", "JournalExport"):
        assert set(spec["components"]["schemas"][name]["properties"]) <= {
            "text", "done", "format", "confirm"
        }  # fmt: skip


@pytest.mark.parametrize("who", OUTSIDERS)
@pytest.mark.parametrize(("method", "path", "body"), ONE_CONNECTION)
def test_ac024_outsiders_and_every_role_get_not_found(
    api: ApiFactory, written: dict[str, str], who: str, method: str, path: str, body: object
) -> None:
    other = api(who)
    real = other.error(method, path.format(**written), 404, body)
    fake = {k: uid(f"no-such-{k}") for k in written}
    unknown = other.error(method, path.format(**fake), 404, body)
    assert (real["code"], real["message"]) == (unknown["code"], unknown["message"])
    still_there(api)


@pytest.mark.parametrize(("method", "path", "body"), ROW)
def test_the_pair_mate_cannot_touch_the_authors_rows(
    api: ApiFactory, written: dict[str, str], method: str, path: str, body: object
) -> None:
    lily = api("lily")
    real = lily.error(method, path.format(**written), 404, body)
    unknown = {**written, "note_id": uid("no-note"), "item_id": uid("no-item")}
    missing = lily.error(method, path.format(**unknown), 404, body)
    assert (real["code"], real["message"]) == (missing["code"], missing["message"])
    still_there(api)


def test_the_pair_mate_sees_only_their_own_journal_on_the_same_path(
    api: ApiFactory, written: dict[str, str]
) -> None:
    lily = api("lily")
    for path in (f"/connections/{CONN}/journal", f"/connections/{CONN}/prep", "/connections",
                 f"/connections/{CONN}", "/journal/past", "/journal/reflection"):  # fmt: skip
        text = json.dumps(lily.ok("GET", path))
        assert "zebra" not in text and written["note_id"] not in text, path
    assert lily.ok("GET", f"/connections/{CONN}/journal")["notes"] == []
    assert lily.ok("GET", "/connections")[0]["journal"] == {
        "notes": 0, "open_items": 0, "done_items": 0
    }  # fmt: skip
    lily.ok("POST", f"/connections/{CONN}/notes", {"text": "Lily's own"}, 201)
    still_there(api)


@pytest.mark.parametrize("who", [*OUTSIDERS, "lily"])
@pytest.mark.parametrize(("method", "path", "body"), OWN_ONLY)
def test_pathless_routes_answer_from_the_session_only(
    api: ApiFactory, written: dict[str, str], who: str, method: str, path: str, body: object
) -> None:
    """No parameter points these at another person, and a forged one changes nothing."""
    forged = {"author_id": uid("sam"), "actor_id": uid("sam"), "user_id": uid("sam")}
    plain = api(who).http.request(method, path, json=body)
    pointed = api(who).http.request(method, path, json=body, params=forged)
    assert plain.status_code == pointed.status_code
    assert "zebra" not in plain.text + pointed.text and written["note_id"] not in pointed.text


@pytest.mark.parametrize(("method", "path", "body"), [r for r in ROUTES if r[2] is not None])
def test_a_forged_author_in_the_body_is_refused(
    api: ApiFactory, written: dict[str, str], method: str, path: str, body: dict[str, object]
) -> None:
    for key in ("author_id", "actor_id", "user_id", "connection_id"):
        forged = {**body, key: uid("sam")}
        assert api("lily").error(method, path.format(**written), 422, forged)
    still_there(api)


@pytest.mark.parametrize(("method", "path", "body"), ROUTES)
def test_signed_out_visitors_get_401(
    api: ApiFactory, written: dict[str, str], method: str, path: str, body: object
) -> None:
    assert api(None).error(method, path.format(**written), 401, body)


def test_a_row_is_reachable_only_through_its_own_connection(
    api: ApiFactory, written: dict[str, str]
) -> None:
    req = api("sam").ok("POST", "/requests", {"recipient_id": uid("mei")}, status=201)
    other = api("mei").ok("POST", f"/requests/{req['id']}/accept")["id"]
    for method, path, body in ROW:
        wrong = path.format(**{**written, "connection_id": other})
        assert api("sam").error(method, wrong, 404, body)
    still_there(api)


@pytest.mark.parametrize(("method", "path", "body"), ONE_CONNECTION)
def test_after_removal_neither_side_reaches_the_connection_paths(
    api: ApiFactory, written: dict[str, str], method: str, path: str, body: object
) -> None:
    api("sam").ok("POST", f"/connections/{CONN}/remove", {"confirm": True}, status=204)
    for who in ("sam", "lily"):
        assert api(who).error(method, path.format(**written), 404, body)
    with new_session() as db:
        assert not db.scalars(select(JournalNote)).all() + db.scalars(select(JournalItem)).all()


def test_kept_notes_stay_closed_to_the_remover_and_to_staff(
    api: ApiFactory, written: dict[str, str]
) -> None:
    api("lily").ok("POST", f"/connections/{CONN}/remove", {"confirm": True}, status=204)
    for who in ("lily", *OUTSIDERS):
        other = api(who)
        assert other.ok("GET", "/journal/past") == []
        assert other.error("DELETE", f"/journal/past/{CONN}", 404)
        assert other.error("DELETE", f"/connections/{CONN}/notes/{written['note_id']}", 404)
    kept = api("sam").ok("GET", "/journal/past")
    assert [n["text"] for n in kept[0]["notes"]] == [SECRET]


def test_a_blocked_or_blocking_pair_mate_reaches_nothing_more(
    api: ApiFactory, written: dict[str, str]
) -> None:
    api("lily").ok("POST", "/blocks", {"user_id": uid("sam")}, status=201)
    still_there(api)  # Lily's block changes nothing in Sam's journal (AC-027)
    for method, path, body in ROW:
        assert api("lily").error(method, path.format(**written), 404, body)
    assert "zebra" not in json.dumps(api("lily").ok("GET", f"/connections/{CONN}/journal"))


def test_no_staff_view_contains_journal_content(api: ApiFactory, written: dict[str, str]) -> None:
    ada = api("ada")
    for path in ("/admin/metrics", "/admin/users", "/admin/access-log", "/admin/reports"):
        text = json.dumps(ada.ok("GET", path))
        assert "zebra" not in text and written["note_id"] not in text, path
