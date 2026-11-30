"""PRD v1.3 slice 2, added by @qa.eng: AC-042 and MN-025 checks the builder's tests did not have."""

import json
from collections.abc import Callable
from datetime import timedelta
from typing import Any

import pytest
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError

from app.db.models import Event, ModelTrace
from app.db.session import new_session
from app.main import app
from app.services import policy
from tests.helpers import Api, uid

ApiFactory = Callable[..., Api]


def test_ac042_upcoming_lists_only_approved_events_that_have_not_ended_by_date(
    api: ApiFactory,
) -> None:
    """The Events row reads `GET /events?when=upcoming`; everyone gets the same list."""
    now = policy.now()
    with new_session() as db:
        template = db.scalars(select(Event).where(Event.state == "approved")).first()
        assert template is not None
        columns = [c.key for c in Event.__table__.columns if c.key not in ("id", "created_at")]
        values = {c: getattr(template, c) for c in columns}
        for title, state, start in [
            ("later", "approved", 9), ("soon", "approved", 1), ("running", "approved", -1),
            ("ended", "approved", -50), ("a draft", "draft", 2), ("queued", "submitted", 2),
            ("refused", "rejected", 2), ("called off", "cancelled", 2),
        ]:  # fmt: skip
            starts = now + timedelta(hours=start)
            db.add(Event(**{**values, "title": title, "state": state, "starts_at": starts,
                            "ends_at": starts + timedelta(hours=2)}))  # fmt: skip
        db.commit()
    # Olivia organises, Ada is the admin: neither sees more here than Dee does.
    for persona in ("dee", "olivia", "ada"):
        events = api(persona).ok("GET", "/events", params={"when": "upcoming"})
        titles = [e["title"] for e in events]
        assert {e["state"] for e in events} == {"approved"}
        assert [t for t in titles if t in ("running", "soon", "later")] == [
            "running", "soon", "later",
        ]  # fmt: skip
        assert {"ended", "a draft", "queued", "refused", "called off"}.isdisjoint(titles)
        assert [e["starts_at"] for e in events] == sorted(e["starts_at"] for e in events)


def _avatar_holders(value: Any, path: str = "") -> set[str]:
    """Where an `avatar` key sits in a response, by the keys above it."""
    if isinstance(value, dict):
        found = {path} if "avatar" in value else set()
        return found.union(*(_avatar_holders(v, f"{path}.{k}") for k, v in value.items()))
    if isinstance(value, list):
        return set().union(*(_avatar_holders(v, path) for v in value))
    return set()


def test_an_avatar_is_returned_on_person_cards_only(api: ApiFactory) -> None:
    """Declared on PersonCard and nowhere else; personas, member lists and exports have none."""
    schemas = app.openapi()["components"]["schemas"]
    assert {n for n, s in schemas.items() if "avatar" in s.get("properties", {})} == {"PersonCard"}
    sam, mei = api("sam"), api("mei")
    assert _avatar_holders(mei.ok("GET", "/session/personas")) == set()
    assert _avatar_holders(mei.ok("GET", "/session")) == set()
    assert _avatar_holders(sam.ok("GET", "/connections")) == {".person"}
    inbox = mei.ok("GET", "/requests")
    assert _avatar_holders(inbox) <= {".incoming.person", ".outgoing.person"}


def test_no_endpoint_takes_a_file_or_an_avatar() -> None:
    """US-034 AC3 and CR-030: no upload, and no request body has the number."""
    spec = app.openapi()
    for path, item in spec["paths"].items():
        for method, operation in item.items():
            content = operation.get("requestBody", {}).get("content", {})
            assert set(content) <= {"application/json"}, f"{method} {path}"
            assert "avatar" not in json.dumps(content) and "avatar" not in path
    for name, schema in spec["components"]["schemas"].items():
        if name != "PersonCard":
            assert "avatar" not in schema.get("properties", {}), name


@pytest.mark.parametrize("number", [0, -1, 100])
def test_the_database_refuses_a_number_outside_the_range(number: int) -> None:
    with new_session() as db, pytest.raises(IntegrityError, match="avatar_valid"):
        db.execute(
            text("UPDATE users SET avatar = :n WHERE id = :i"), {"n": number, "i": uid("mei")}
        )


def test_suggestions_and_their_trace_hold_no_avatar(
    api: ApiFactory, fake_crew: Callable[..., list[dict[str, Any]]]
) -> None:
    """The card in the answer has the number; what went to the model and the log does not."""

    def output(inputs: dict[str, str]) -> dict[str, Any]:
        data = json.loads(inputs["payload"].replace("(", "{").replace(")", "}"))
        items = [
            {
                "candidate_id": p["id"],
                "kind": "person",
                "cited_fields": ["interests"],
                "reason": "You both care about marketing.",
            }
            for p in data["people"]
        ]
        return {"items": items}

    calls = fake_crew(output)
    body = api("mei").ok("POST", "/suggestions")
    assert body["status"] == "ok"
    assert all(isinstance(i["person"]["avatar"], int) for i in body["items"] if i["person"])
    assert "avatar" not in json.dumps(calls[-1]["inputs"])
    with new_session() as db:
        row = db.scalars(select(ModelTrace)).one()
        logged = json.dumps({c.key: str(getattr(row, c.key)) for c in ModelTrace.__table__.columns})
    assert "avatar" not in logged
