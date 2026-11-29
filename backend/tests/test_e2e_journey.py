"""MP-004 / AC-014: the scripted end-to-end journey on the seed dataset (added by @qa.eng).

admin approves event -> attendance confirmed -> opt in -> AI suggestion -> request -> accept
-> mutual contact share -> catch-up log -> join circle.

Every step goes through the HTTP API with a session per persona; only the model is a stand-in
(`fake_crew`), so the test spends nothing. The event is created fresh by the organiser, so the
publication gate is exercised rather than taken from the seed. Time is advanced by moving the
event's dates into the past once people have registered (the event "happens").
"""

import json
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import func, select, update

from app.db.models import CircleMembership, ConnectionRequestRow, Event
from app.db.session import new_session
from tests.helpers import Api, names, uid

ApiFactory = Callable[..., Api]
FakeCrew = Callable[..., list[dict[str, Any]]]
TABLE = uid("circle-table")


def suggest_first_person_and_circle(inputs: dict[str, str]) -> dict[str, Any]:
    data = json.loads(inputs["payload"].replace("(", "{").replace(")", "}"))
    items: list[dict[str, Any]] = [
        {"candidate_id": p["id"], "kind": "person", "reason": "You share an interest.",
         "cited_fields": ["interests"]}
        for p in data["people"]
    ]  # fmt: skip
    return {"items": items}


def counts() -> tuple[int, int]:
    with new_session() as db:
        return (
            db.scalar(select(func.count()).select_from(ConnectionRequestRow)) or 0,
            db.scalar(select(func.count()).select_from(CircleMembership)) or 0,
        )


def test_mp004_scripted_journey_end_to_end(api: ApiFactory, fake_crew: FakeCrew) -> None:
    olivia, ada, felix = api("olivia"), api("ada"), api("felix")
    dee, ravi, tom = api("dee"), api("ravi"), api("tom")
    dee_listed_before = dee.ok("GET", "/me/profile")["directory_listed"]

    # 1. The organiser drafts and submits an event; nobody else can see it (AC-006, MN-005).
    start = datetime.now(UTC) + timedelta(days=2)
    event = olivia.ok("POST", "/events", {
        "title": "QA Journey Breakfast", "starts_at": start.isoformat(),
        "ends_at": (start + timedelta(hours=2)).isoformat(), "mode": "in_person",
    }, 201)  # fmt: skip
    eid = event["id"]
    assert olivia.ok("POST", f"/events/{eid}/submit")["state"] == "submitted"
    assert eid not in {e["id"] for e in dee.ok("GET", "/events")}
    assert dee.error("GET", f"/events/{eid}", 404)["code"] == "not_found"
    assert dee.error("POST", f"/events/{eid}/registrations", 404)

    # 2. The admin approves; the decision is logged with admin and time (MP-002, NFR-008).
    decided = ada.ok("POST", f"/admin/events/{eid}/decision", {"decision": "approve"})
    assert decided["state"] == "approved"
    log = decided["approvals"][-1]
    assert log["decision"] == "approve" and log["admin"]["display_name"] == "Ada (Admin)"
    assert log["decided_at"]
    assert eid in {e["id"] for e in dee.ok("GET", "/events")}

    # 3. Three people register; registering is not attendance (MN-007).
    for person in (dee, ravi, tom):
        person.ok("POST", f"/events/{eid}/registrations")
    assert dee.error("GET", f"/events/{eid}/reconnect", 403)["code"] == "attendance_not_confirmed"

    # The event happens: move it into the past.
    with new_session() as db:
        past = datetime.now(UTC) - timedelta(hours=3)
        ends = past + timedelta(hours=2)
        db.execute(update(Event).where(Event.id == eid).values(starts_at=past, ends_at=ends))
        db.commit()

    # 4. The organiser confirms Dee and Ravi attended; Tom registered but did not attend.
    for key in ("dee", "ravi"):
        olivia.ok("PUT", f"/events/{eid}/attendance", {"user_id": uid(key), "attended": True})
    sheet = olivia.ok("GET", f"/events/{eid}/attendance")
    assert sheet["counts"]["confirmed"] == 2 and sheet["counts"]["registered"] == 3
    assert tom.error("PUT", f"/events/{eid}/reconnect-consent", 403, {"opted_in": True})

    # 5. Both opt in to reconnect; each sees the other, never Tom (AC-002).
    for person in (dee, ravi):
        person.ok("PUT", f"/events/{eid}/reconnect-consent", {"opted_in": True})
    seen = names(dee.ok("GET", f"/events/{eid}/reconnect")["people"])
    assert "Ravi" in seen and "Tom" not in seen and "Dee" not in seen
    assert "Dee" in names(ravi.ok("GET", f"/events/{eid}/reconnect")["people"])
    # reconnecting never changes directory consent (MN-001)
    assert dee.ok("GET", "/me/profile")["directory_listed"] == dee_listed_before

    # 6. Dee asks for AI suggestions; the AI path writes nothing (AC-007, MN-003).
    calls = fake_crew(suggest_first_person_and_circle)
    before = counts()
    body = dee.ok("POST", "/suggestions")
    assert body["status"] == "ok" and len(calls) == 1
    suggested = {i["person"]["display_name"]: i for i in body["items"] if i["kind"] == "person"}
    assert "Ravi" in suggested and "Dee" not in suggested
    assert suggested["Ravi"]["reason"] and suggested["Ravi"]["cited_fields"] == ["interests"]
    assert counts() == before
    ravi_id = suggested["Ravi"]["person"]["id"]

    # 7. Dee sends a request; only Ravi may accept it (AC-003, MN-011); no contacts leak (MN-002).
    dee.ok("POST", "/requests", {"recipient_id": ravi_id}, 201)
    incoming = ravi.ok("GET", "/requests")["incoming"]
    req = next(r for r in incoming if r["person"]["display_name"] == "Dee")
    assert "example.test" not in json.dumps(incoming)
    assert dee.error("POST", f"/requests/{req['id']}/accept", 403)
    assert api("mei").error("POST", f"/requests/{req['id']}/accept", 404)
    conn = ravi.ok("POST", f"/requests/{req['id']}/accept")
    cid = conn["id"]
    assert conn["their_contact"] is None

    # 8. Mutual contact share: one grant shows nothing, both grants show both (AC-004).
    dee.ok("PUT", f"/contact-shares/{cid}", {"share": True})
    assert ravi.ok("GET", f"/connections/{cid}")["their_contact"] is None
    assert dee.ok("GET", f"/connections/{cid}")["their_contact"] is None
    ravi.ok("PUT", f"/contact-shares/{cid}", {"share": True})
    assert dee.ok("GET", f"/connections/{cid}")["their_contact"]["email"] == "ravi@example.test"
    assert ravi.ok("GET", f"/connections/{cid}")["their_contact"]["email"] == "dee@example.test"
    assert felix.error("GET", f"/connections/{cid}", 404)  # MN-006

    # 9. A logged catch-up counts once in the funnel (AC-013, MP-005).
    funnel = {u["key"]: u for u in ada.ok("GET", "/admin/metrics")["funnel"]}
    entry = {"on_date": "2026-01-10", "rating": 4}
    dee.ok("POST", f"/connections/{cid}/catch-ups", entry, 201)
    dee.error("POST", f"/connections/{cid}/catch-ups", 409, entry)
    after = {u["key"]: u for u in ada.ok("GET", "/admin/metrics")["funnel"]}
    assert after["first_catch_ups"]["count"] == funnel["first_catch_ups"]["count"] + 1

    # 10. Dee asks to join Founders' Table; a member only once the facilitator approves (AC-011).
    assert dee.ok("POST", f"/circles/{TABLE}/join")["membership"] == "applicant"
    assert dee.ok("GET", f"/circles/{TABLE}")["my_membership"] == "applicant"
    felix.ok("POST", f"/circles/{TABLE}/applications/{uid('dee')}/approve")
    assert dee.ok("GET", f"/circles/{TABLE}")["my_membership"] == "member"
    # attending an event linked or not never made anyone a member (MN-007)
    assert ravi.ok("GET", f"/circles/{TABLE}")["my_membership"] == "applicant"
