"""The catch-up log (US-021 revision 2026-11-29; AC-013, AC-043, CR-029). Written first."""

import json
from collections.abc import Callable
from datetime import timedelta
from typing import Any

import pytest
from sqlalchemy import delete, text

from app.db.models import CatchUpRow
from app.db.session import new_session
from app.services import catch_ups, policy
from tests.helpers import Api, uid

ApiFactory = Callable[..., Api]
CONN = uid("conn-sam-lily")
LOG = f"/connections/{CONN}/catch-ups"
OUTSIDERS = ("mei", "ada", "felix", "olivia", "chris", "grace")


@pytest.fixture(autouse=True)
def no_seeded_entry() -> None:
    with new_session() as db:
        db.execute(delete(CatchUpRow))
        db.commit()


def log(c: Api, day: str, rating: int | None = None) -> dict[str, Any]:
    out: dict[str, Any] = c.ok("POST", LOG, {"on_date": day, "rating": rating}, 201)
    return out


def mine(c: Api) -> list[tuple[str, int | None]]:
    rows = c.ok("GET", f"/connections/{CONN}")["catch_ups"]
    assert rows == {x["id"]: x for x in c.ok("GET", "/connections")}[CONN]["catch_ups"]
    return [(r["on_date"], r["rating"]) for r in rows]


def funnel(api: ApiFactory) -> tuple[int, int]:
    units = {u["key"]: u["count"] for u in api("ada").ok("GET", "/admin/metrics")["funnel"]}
    return units["first_catch_ups"], units["second_catch_ups"]


def test_log_edit_and_delete_any_number(api: ApiFactory) -> None:
    sam = api("sam")
    assert mine(sam) == []
    log(sam, "2026-01-05", 4)
    log(sam, "2026-03-01")
    entry = log(sam, "2026-02-01", 2)
    assert set(entry) == {"id", "on_date", "rating"}
    assert mine(sam) == [("2026-03-01", None), ("2026-02-01", 2), ("2026-01-05", 4)]
    changed = sam.ok("PUT", f"{LOG}/{entry['id']}", {"on_date": "2026-04-01", "rating": None})
    assert changed == {"id": entry["id"], "on_date": "2026-04-01", "rating": None}
    assert mine(sam)[0] == ("2026-04-01", None)
    sam.ok("DELETE", f"{LOG}/{entry['id']}", status=204)
    assert mine(sam) == [("2026-03-01", None), ("2026-01-05", 4)]


def test_ac013_the_same_date_twice_is_refused_and_counts_once(api: ApiFactory) -> None:
    sam = api("sam")
    first = log(sam, "2026-01-15", 4)
    err = sam.error("POST", LOG, 409, {"on_date": "2026-01-15"})
    assert err["code"] == "catch_up_same_day"
    assert err["message"] == (
        "You've already logged a catch-up on 15 January. Edit that one instead."
    )
    assert mine(sam) == [("2026-01-15", 4)] and funnel(api) == (1, 0)
    other = log(sam, "2026-01-16")
    sam.error("PUT", f"{LOG}/{other['id']}", 409, {"on_date": "2026-01-15"})
    sam.ok("PUT", f"{LOG}/{first['id']}", {"on_date": "2026-01-15", "rating": 5})  # its own date
    log(api("lily"), "2026-01-15")  # another person's date is no concern of mine


def test_refusals(api: ApiFactory, monkeypatch: pytest.MonkeyPatch) -> None:
    sam = api("sam")
    tomorrow = (policy.today() + timedelta(days=1)).isoformat()
    err = sam.error("POST", LOG, 422, {"on_date": tomorrow})
    assert (err["code"], err["message"]) == ("date_in_future", "Choose today or an earlier date.")
    log(sam, policy.today().isoformat())
    for bad in ({}, {"on_date": None}, {"on_date": "2026-01-01", "rating": 6},
                {"on_date": "2026-01-01", "rating": 0}):  # fmt: skip
        sam.error("POST", LOG, 422, bad)
    monkeypatch.setattr(catch_ups, "LIMIT", 1)
    err = sam.error("POST", LOG, 409, {"on_date": "2026-01-01"})
    assert err["code"] == "catch_up_limit"
    assert err["message"] == "You've reached 1 catch-ups with Lily. Delete one to add another."
    log(api("lily"), "2026-01-01")  # the limit is per person


def test_the_limit_is_a_hundred() -> None:
    assert catch_ups.LIMIT == 100


def test_funnel_takes_the_higher_of_the_two_counts(api: ApiFactory) -> None:
    sam, lily = api("sam"), api("lily")
    assert funnel(api) == (0, 0)
    log(lily, "2026-01-01")
    log(sam, "2026-01-01")
    assert funnel(api) == (1, 0)  # one meet-up logged by both is one
    log(sam, "2026-01-02")
    assert funnel(api) == (1, 1)
    log(lily, "2026-01-03")
    log(sam, "2026-01-04")
    assert funnel(api) == (1, 1)  # a pair counts once however many they log


@pytest.mark.parametrize("who", [*OUTSIDERS, "lily"])
def test_cr029_nobody_else_reads_or_changes_an_entry(api: ApiFactory, who: str) -> None:
    entry = log(api("sam"), "2026-01-15", 4)
    other = api(who)
    unknown = f"{LOG}/{uid('no-such-row')}"
    body = {"on_date": "2026-01-16", "rating": 1}
    for method, sent in (("PUT", body), ("DELETE", None)):
        a = other.error(method, f"{LOG}/{entry['id']}", 404, sent)
        b = other.error(method, unknown, 404, sent)
        assert {**a, "trace_id": ""} == {**b, "trace_id": ""}
    if who != "lily":
        other.error("POST", LOG, 404, body)
    assert mine(api("sam")) == [("2026-01-15", 4)]


def test_cr029_no_response_to_anyone_else_changes_when_one_person_logs(api: ApiFactory) -> None:
    """AC-043: byte-for-byte the same for the pair-mate and others, before and after."""
    paths = {
        "lily": [f"/connections/{CONN}", "/connections", f"/connections/{CONN}/prep", "/requests",
                 f"/connections/{CONN}/journal", "/journal/past", "/journal/reflection",
                 "/directory", "/discover", "/me/profile"],
        "ada": ["/admin/users", "/admin/access-log", "/admin/reports", "/directory"],
        "mei": ["/directory", "/discover", "/connections"],
    }  # fmt: skip
    clients = {who: api(who) for who in paths}

    def seen() -> dict[str, str]:
        return {f"{w} {p}": clients[w].get(p).text for w, ps in paths.items() for p in ps}

    assert clients["lily"].get(f"/connections/{CONN}/prep").status_code == 200
    before = seen()
    sam = api("sam")
    entry = log(sam, "2026-01-15", 2)
    log(sam, "2026-01-16", 5)
    sam.ok("DELETE", f"{LOG}/{entry['id']}", status=204)
    assert seen() == before
    log(clients["lily"], "2026-01-15", 5)
    assert mine(clients["lily"]) == [("2026-01-15", 5)]
    assert "2026-01-16" not in json.dumps(clients["lily"].ok("GET", f"/connections/{CONN}"))


def test_an_ended_connection_refuses_every_write(api: ApiFactory) -> None:
    sam, lily = api("sam"), api("lily")
    entry = log(lily, "2026-01-15")
    sam.ok("POST", f"/connections/{CONN}/remove", {"confirm": True}, status=204)
    lily.error("POST", LOG, 404, {"on_date": "2026-01-16"})
    lily.error("PUT", f"{LOG}/{entry['id']}", 404, {"on_date": "2026-01-16"})
    lily.error("DELETE", f"{LOG}/{entry['id']}", 404)
    assert funnel(api) == (1, 0)


def test_the_old_endpoint_is_gone(api: ApiFactory) -> None:
    r = api("sam").put(f"/connections/{CONN}/follow-ups/1", {"met": True})
    assert r.status_code == 404
    assert "follow_ups" not in api("sam").ok("GET", f"/connections/{CONN}")


def test_the_table_has_row_level_security() -> None:
    with new_session() as db:
        on = db.scalar(text("SELECT relrowsecurity FROM pg_class WHERE relname = 'catch_ups'"))
        assert on is True
        assert db.scalar(text("SELECT to_regclass('follow_up_reports')")) is None
