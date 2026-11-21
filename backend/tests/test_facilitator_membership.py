"""A facilitator is a member of every circle they facilitate (operator decision 2026-11-21).

Derived from `circle_facilitators`; no membership row is written. Partially answers PRD OQ-04.
MD-009, MD-022, CR-016 and MN-004 are unchanged.
"""

from collections.abc import Callable

from sqlalchemy import select

from app.db.models import CircleFacilitator, CircleMembership, StaffAccessLog
from app.db.session import new_session
from tests.helpers import Api, uid

ApiFactory = Callable[..., Api]
TABLE, FAITH, COMMUNITY = uid("circle-table"), uid("circle-faith"), uid("circle-community")


def _rows(circle_id: str, persona: str) -> list[str]:
    with new_session() as db:
        return list(
            db.scalars(
                select(CircleMembership.status).where(
                    CircleMembership.circle_id == circle_id,
                    CircleMembership.user_id == uid(persona),
                )
            )
        )


def _add_row(circle_id: str, persona: str, status: str) -> None:
    with new_session() as db:
        db.add(CircleMembership(circle_id=circle_id, user_id=uid(persona), status=status))
        db.commit()


def test_facilitator_is_reported_as_a_member_on_cards_and_detail(api: ApiFactory) -> None:
    felix = api("felix")
    card = next(c for c in felix.ok("GET", "/circles") if c["id"] == TABLE)
    assert card["my_membership"] == "member" and card["i_am_facilitator"] is True
    detail = felix.ok("GET", f"/circles/{TABLE}")
    assert detail["my_membership"] == "member"
    # the same derivation on discovery cards
    found = next(c for c in felix.ok("GET", "/discover")["circles"] if c["id"] == TABLE)
    assert found["my_membership"] == "member"
    # not on circles he does not facilitate
    assert felix.ok("GET", f"/circles/{FAITH}")["my_membership"] == "none"
    assert {c["name"] for c in felix.ok("GET", "/circles", params={"mine": True})} == {
        "Founders' Table"
    }


def test_join_on_own_circle_is_a_no_op_returning_member(api: ApiFactory) -> None:
    felix = api("felix")
    assert felix.ok("POST", f"/circles/{TABLE}/join") == {
        "circle_id": TABLE,
        "membership": "member",
    }
    assert felix.ok("POST", f"/circles/{TABLE}/join")["membership"] == "member"  # idempotent
    assert _rows(TABLE, "felix") == []
    applicants = felix.ok("GET", f"/circles/{TABLE}/applications")
    assert {a["display_name"] for a in applicants} == {"Ravi"}


def test_facilitator_cannot_leave_own_circle(api: ApiFactory) -> None:
    felix = api("felix")
    err = felix.error("DELETE", f"/circles/{TABLE}/membership", 409)
    assert err["code"] == "facilitator_cannot_leave"
    assert err["message"] == "You facilitate this circle, so you can't leave it."
    assert felix.ok("GET", f"/circles/{TABLE}")["my_membership"] == "member"
    # leaving a circle someone else facilitates still works
    felix.ok("POST", f"/circles/{FAITH}/join")
    assert felix.delete(f"/circles/{FAITH}/membership").status_code == 204


def test_member_list_includes_facilitators_marked_and_counted_once(api: ApiFactory) -> None:
    sam = api("sam")  # a member of Founders' Table, whose list is visible to members
    detail = sam.ok("GET", f"/circles/{TABLE}")
    marks = {m["display_name"]: m["is_facilitator"] for m in detail["members"]}
    assert marks == {"Felix": True, "Mei": False, "Sam": False}
    assert detail["member_count"] == 3
    # a legacy member row for the facilitator does not double count
    _add_row(TABLE, "felix", "member")
    detail = sam.ok("GET", f"/circles/{TABLE}")
    assert detail["member_count"] == 3 and len(detail["members"]) == 3
    card = next(c for c in sam.ok("GET", "/circles") if c["id"] == TABLE)
    assert card["member_count"] == 3
    # open circle, list visible to everyone: Grace (facilitator) plus Lily
    faith = api("dee").ok("GET", f"/circles/{FAITH}")
    assert {(m["display_name"], m["is_facilitator"]) for m in faith["members"]} == {
        ("Grace", True),
        ("Lily", False),
    }
    assert faith["member_count"] == 2


def test_legacy_applicant_row_for_a_facilitator_is_not_an_application(api: ApiFactory) -> None:
    _add_row(TABLE, "felix", "applicant")
    felix = api("felix")
    applicants = felix.ok("GET", f"/circles/{TABLE}/applications")
    assert {a["display_name"] for a in applicants} == {"Ravi"}
    detail = felix.ok("GET", f"/circles/{TABLE}")
    assert detail["pending_applications"] == 1 and detail["my_membership"] == "member"
    admin = api("ada")
    assert admin.error("POST", f"/circles/{TABLE}/applications/{uid('felix')}/approve", 404)
    assert admin.error("POST", f"/circles/{TABLE}/applications/{uid('felix')}/decline", 404)
    assert admin.ok("GET", f"/circles/{TABLE}")["pending_applications"] == 1
    # the member list never shows him twice or as an applicant
    members = [m["display_name"] for m in admin.ok("GET", f"/circles/{TABLE}")["members"]]
    assert members.count("Felix") == 1


def test_facilitator_membership_grants_no_new_staff_access(api: ApiFactory) -> None:
    """MD-022, CR-016: matching-only fields stay scoped to members and applicants who hold a
    row. A facilitator's derived membership does not make them a subject for another
    facilitator, and a facilitator is not reachable through someone else's circle."""
    ada = api("ada")
    # add Sam as co-facilitator of Founders' Table
    with new_session() as db:
        db.add(CircleFacilitator(circle_id=TABLE, user_id=uid("sam")))
        db.delete(db.get(CircleMembership, (TABLE, uid("sam"))))
        db.commit()
    felix = api("felix")
    # Sam is now a member only by facilitation: Felix may not read his matching fields
    assert felix.error("GET", f"/circles/{TABLE}/members/{uid('sam')}/matching-fields", 404)
    # Felix is listed in his circle but is not a subject for Grace's circle
    grace = api("grace")
    assert grace.error("GET", f"/circles/{FAITH}/members/{uid('felix')}/matching-fields", 404)
    # Chris facilitates the community circle; Founders' Table member list stays hidden to him
    chris = api("chris")
    table = chris.ok("GET", f"/circles/{TABLE}")
    assert table["members"] is None and table["member_count"] is None
    # nothing was logged for refused views
    with new_session() as db:
        assert db.scalars(select(StaffAccessLog)).all() == []
    assert ada.ok("GET", "/admin/access-log") == []


def test_community_circle_facilitator_membership_writes_nothing_to_profile(
    api: ApiFactory,
) -> None:
    """MN-004: derived membership writes no row and nothing to the facilitator's profile."""
    chris = api("chris")
    before = chris.ok("GET", "/me/profile")
    assert chris.ok("POST", f"/circles/{COMMUNITY}/join")["membership"] == "member"
    assert _rows(COMMUNITY, "chris") == []
    assert before | {"updated_at": 0} == chris.ok("GET", "/me/profile") | {"updated_at": 0}
    community = chris.ok("GET", f"/circles/{COMMUNITY}")
    assert [(m["display_name"], m["is_facilitator"]) for m in community["members"]] == [
        ("Chris", True)
    ]
