"""Avatars, data part only (ux.md 12.8; MN-025, UX-063)."""

import json
import os
from collections.abc import Callable
from typing import Any

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import text

from app import seed
from app.ai import suggestions
from app.api.deps import Actor
from app.db.models import User
from app.db.session import get_engine, new_session
from app.domain import vocab
from tests.conftest import BACKEND
from tests.helpers import Api, uid

ApiFactory = Callable[..., Api]
GALLERY = {1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 15, 21, 22, 23, 24}


def _stored() -> dict[str, int | None]:
    with new_session() as db:
        return {str(u.id): u.avatar for u in db.query(User)}


def _mei() -> Actor:
    return Actor(seed.sid("mei"), "s", is_admin=False, is_organiser=False, display_name="Mei")


def test_a_new_user_has_no_avatar() -> None:
    with new_session() as db:
        user = User(display_name="Nobody")
        db.add(user)
        db.flush()
        db.refresh(user)
        assert user.avatar is None


def test_every_person_card_carries_the_owners_avatar(api: ApiFactory) -> None:
    stored = _stored()
    sam = api("sam")
    for path in ("/directory", "/discover"):
        for card in sam.ok("GET", path)["people"]:
            assert card["avatar"] == stored[card["id"]], path
    conn = sam.ok("GET", f"/connections/{uid('conn-sam-lily')}")
    assert conn["person"]["avatar"] == stored[uid("lily")]
    with new_session() as db:
        db.execute(text("UPDATE users SET avatar = NULL WHERE id = :i"), {"i": uid("felix")})
        db.commit()
    cards = {c["display_name"]: c for c in sam.ok("GET", "/discover")["people"]}
    assert cards["Felix"]["avatar"] is None


def test_the_seed_order_is_fixed_and_from_the_gallery() -> None:
    assert len(seed.AVATARS) == len(seed.PEOPLE)
    assert set(seed.AVATARS) <= GALLERY
    stored = _stored()
    assert {k: stored[uid(k)] for k in seed.PEOPLE} == dict(
        zip(seed.PEOPLE, seed.AVATARS, strict=True)
    )


def test_the_assignment_ignores_every_profile_field(monkeypatch: pytest.MonkeyPatch) -> None:
    """MN-025: scrambling names, stages and fields moves no avatar."""
    before = _stored()
    people = list(seed.PEOPLE.values())
    turned = dict(zip(seed.PEOPLE, people[5:] + people[:5], strict=True))
    monkeypatch.setattr(seed, "PEOPLE", turned)
    with new_session() as db:
        seed.reset(db)
        db.commit()
    assert _stored() == before


def test_an_avatar_is_not_a_profile_field_and_never_reaches_the_model() -> None:
    assert "avatar" not in {f.value for f in vocab.ProfileField}
    assert "avatar" not in vocab.CITABLE_FIELD_NAMES
    with new_session() as db:
        mei = db.get(User, seed.sid("mei"))
        assert mei is not None and mei.avatar is not None
        actor = _mei()
        ctx, _, _ = suggestions.build_context(db, actor)
        assert ctx.people
        assert "avatar" not in suggestions.render_payload(ctx)


def test_an_avatar_changes_no_order_and_no_candidate(api: ApiFactory) -> None:
    mei = api("mei")

    def snapshot() -> tuple[list[str], str]:
        with new_session() as db:
            actor = _mei()
            ctx, _, _ = suggestions.build_context(db, actor)
            return [c["id"] for c in mei.ok("GET", "/discover")["people"]], json.dumps(
                suggestions.render_payload(ctx)
            )

    before = snapshot()
    with new_session() as db:
        db.execute(text("UPDATE users SET avatar = 24"))
        db.commit()
    assert snapshot() == before


def test_nobody_can_set_an_avatar_yet(api: ApiFactory) -> None:
    """The picker is slice 3: the profile accepts no avatar (and there is no upload)."""
    mei = api("mei")
    profile: dict[str, Any] = mei.ok("GET", "/me/profile")
    assert "avatar" not in profile
    body = {
        k: v
        for k, v in profile.items()
        if k not in ("directory_listed", "onboarding_completed", "updated_at")
    }
    mei.ok("PUT", "/me/profile", body)
    refused = mei.error("PUT", "/me/profile", 422, {**body, "avatar": 3})
    assert refused["fields"][0]["field"] == "avatar"
    assert _stored()[uid("mei")] == dict(zip(seed.PEOPLE, seed.AVATARS, strict=True))["mei"]


def test_the_migration_sets_the_demo_people_and_nobody_else() -> None:
    """A database seeded before this slice, upgraded without a reseed (ux.md 12.8)."""
    cfg = Config(os.path.join(BACKEND, "alembic.ini"))
    cfg.set_main_option("script_location", os.path.join(BACKEND, "migrations"))
    seeded = _stored()
    with new_session() as db:
        other = User(display_name="Not from the seed", avatar=None)
        db.add(other)
        db.commit()
        other_id = str(other.id)
    get_engine().dispose()
    try:
        command.downgrade(cfg, "0005")
        with get_engine().connect() as conn:
            columns = conn.execute(
                text("SELECT column_name FROM information_schema.columns "
                     "WHERE table_name = 'users'")
            ).scalars().all()  # fmt: skip
        assert "avatar" not in columns
    finally:
        get_engine().dispose()
        command.upgrade(cfg, "head")
        get_engine().dispose()
    after = _stored()
    assert after.pop(other_id) is None
    assert after == seeded
