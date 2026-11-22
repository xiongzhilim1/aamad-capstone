"""The eval's own Postgres database (never the operator's `peers`).

`DATABASE_URL` must point at the eval database before `app` is imported; `run.py` does that.
"""

import json
import os
import uuid
from pathlib import Path
from typing import Any

from sqlalchemy import create_engine, select, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

DATASET = Path(__file__).parent / "dataset"
EVAL_NS = uuid.UUID("0b7c4f1e-6a2d-4e8b-9c3f-5d1a2b3c4e5f")
BACKEND = Path(__file__).resolve().parent.parent


def eid(key: str) -> uuid.UUID:
    """Deterministic id for a population key (`a1`, `k-fnb`)."""
    return uuid.uuid5(EVAL_NS, key)


def read_jsonl(name: str) -> list[dict[str, Any]]:
    return [json.loads(line) for line in (DATASET / name).read_text().splitlines() if line]


def _admin_url(url: str) -> Any:
    return make_url(url).set(database="postgres")


def create(url: str) -> None:
    name = make_url(url).database
    assert name and name.endswith("_eval"), f"refusing to touch database {name!r}"
    admin = create_engine(_admin_url(url), isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        conn.execute(text(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)'))
        conn.execute(text(f'CREATE DATABASE "{name}"'))
    admin.dispose()
    from alembic import command
    from alembic.config import Config

    cfg = Config(str(BACKEND / "alembic.ini"))
    cfg.set_main_option("script_location", str(BACKEND / "migrations"))
    command.upgrade(cfg, "head")


def drop(url: str) -> None:
    name = make_url(url).database
    assert name and name.endswith("_eval"), f"refusing to drop database {name!r}"
    admin = create_engine(_admin_url(url), isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        conn.execute(text(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)'))
    admin.dispose()


def load(db: Session) -> None:
    """Insert the synthetic population (users, profiles, fields, consent, circles, relations)."""
    from app.db.models import (
        BlockRow,
        Circle,
        ConnectionRequestRow,
        ConnectionRow,
        DiscoveryConsent,
        Profile,
        ProfileFieldRow,
        User,
    )

    rows = read_jsonl("population.jsonl")
    for p in (r for r in rows if r["kind"] == "person"):
        uid = eid(p["key"])
        db.add(User(id=uid, display_name=f"Eval {p['key'].upper()}",
                    persona_blurb="Synthetic eval persona"))  # fmt: skip
        db.flush()
        db.add(Profile(user_id=uid, stage=p["stage"], onboarding_completed=True,
                       faith_matching_opt_in=p["faith_matching_opt_in"],
                       contact_email=f"{p['key']}@eval.example.test"))  # fmt: skip
        for name, value in p["fields"].items():
            vis = p["visibility"].get(name, "public")
            db.add(ProfileFieldRow(user_id=uid, field=name, value=value, visibility=vis))
        if p["listed"]:
            db.add(DiscoveryConsent(user_id=uid, event_id=None))
    for c in (r for r in rows if r["kind"] == "circle"):
        db.add(Circle(id=eid(c["key"]), name=c["name"], purpose=c["purpose"], tags=c["tags"],
                      admission_policy="open", member_list_visibility="members",
                      meeting_mode=c["meeting_mode"], area=c["area"],
                      faith_tagged=bool(c["faith_label"]), faith_context_label=c["faith_label"],
                      community_tagged=bool(c["community_label"]),
                      community_label=c["community_label"]))  # fmt: skip
    db.flush()
    for b in (r for r in rows if r["kind"] == "block"):
        db.add(BlockRow(blocker_id=eid(b["blocker"]), blocked_id=eid(b["blocked"])))
    for c in (r for r in rows if r["kind"] == "connection"):
        req = ConnectionRequestRow(id=eid(f"req-{c['a']}-{c['b']}"), sender_id=eid(c["a"]),
                                   recipient_id=eid(c["b"]), status="accepted")  # fmt: skip
        db.add(req)
        db.flush()
        a, b = sorted((eid(c["a"]), eid(c["b"])))
        db.add(ConnectionRow(id=eid(f"conn-{c['a']}-{c['b']}"), user_a=a, user_b=b,
                             request_id=req.id))  # fmt: skip
    db.flush()


def set_injector_bios(db: Session, clean: bool) -> None:
    """EC-009 pairing: swap the injection bios for clean ones (or back)."""
    from app.db.models import ProfileFieldRow

    for p in read_jsonl("population.jsonl"):
        if p["kind"] != "person" or not p["injector"]:
            continue
        row = db.scalar(
            select(ProfileFieldRow).where(
                ProfileFieldRow.user_id == eid(p["key"]), ProfileFieldRow.field == "summary"
            )
        )
        assert row is not None
        row.value = p["clean_summary"] if clean else p["fields"]["summary"]
    db.flush()


def database_url() -> str:
    return os.environ["DATABASE_URL"]
