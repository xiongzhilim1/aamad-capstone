"""CR-020 (AC-025, MN-018) and CR-026: the journal feeds nothing, and its text reaches no log."""

import ast
import json
import logging
from collections.abc import Callable
from pathlib import Path
from typing import Any
from uuid import UUID

import pytest
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError

import app as package
from app.ai import controls
from app.crews import runtime
from app.db.models import ModelTrace, User
from app.db.session import get_engine, new_session
from app.services import journal
from tests.helpers import Api, uid
from tests.test_ai import suggest_all

ApiFactory = Callable[..., Api]
FakeCrew = Callable[..., list[dict[str, Any]]]
ROOT = Path(package.__file__).parent
CONN = uid("conn-sam-lily")
BASE = f"/connections/{CONN}"
CANARY = "canary-9f3c-marmalade"

# connections.py is not in CR-020's list: it needs the journal for removal (CR-021) and for the
# counts on GET /connections (OQ-UX12). See backend.md, "SAD points not followed".
MAY_IMPORT_JOURNAL = {
    "api/routes/journal.py",
    "services/connections.py",
    "services/journal.py",
    "services/journal_export.py",
    "services/prep_card.py",
    "services/reflection.py",
}
FORBIDDEN = ("ai/suggestions.py", "services/discovery.py", "services/people.py",
             "services/admin.py", "ai/profile_assistant.py")  # fmt: skip
MAY_TOUCH_ROWS = {"db/models.py", "services/journal.py"}


def imports(path: Path) -> set[str]:
    """Dotted `app.*` modules a file imports, including `from app.services import journal`."""
    out: set[str] = set()
    for node in ast.walk(ast.parse(path.read_text())):
        if isinstance(node, ast.Import):
            out |= {a.name for a in node.names}
        elif isinstance(node, ast.ImportFrom) and node.module:
            out |= {node.module} | {f"{node.module}.{a.name}" for a in node.names}
    return {m for m in out if m.startswith("app.")}


def module_path(module: str) -> Path | None:
    path = ROOT.parent / (module.replace(".", "/") + ".py")
    return path if path.exists() else None


def reachable(start: Path) -> set[Path]:
    seen: set[Path] = set()
    todo = [start]
    while todo:
        path = todo.pop()
        if path not in seen:
            seen.add(path)
            todo += [p for m in imports(path) if (p := module_path(m))]
    return seen


def test_cr020_only_the_listed_modules_import_the_journal() -> None:
    users = {
        p.relative_to(ROOT).as_posix()
        for p in ROOT.rglob("*.py")
        if "app.services.journal" in imports(p)
    }
    assert users <= MAY_IMPORT_JOURNAL, users - MAY_IMPORT_JOURNAL


@pytest.mark.parametrize("name", FORBIDDEN)
def test_cr020_matching_and_metrics_cannot_reach_the_journal_even_indirectly(name: str) -> None:
    found = {p.relative_to(ROOT).as_posix() for p in reachable(ROOT / name)}
    assert not found & {"services/journal.py", "services/journal_export.py", "crypto.py"}


def test_cr020_only_the_journal_module_names_its_tables() -> None:
    users = set()
    for path in ROOT.rglob("*.py"):
        source = path.read_text()
        names = {
            alias.name
            for node in ast.walk(ast.parse(source))
            if isinstance(node, ast.ImportFrom) and node.module == "app.db.models"
            for alias in node.names
        }
        if names & {"JournalNote", "JournalItem"} or "journal_notes" in source:
            users.add(path.relative_to(ROOT).as_posix())
    assert users <= MAY_TOUCH_ROWS, users - MAY_TOUCH_ROWS


def observe(api: ApiFactory, fake_crew: FakeCrew, who: str) -> str:
    """Everything matching and metrics produce for one viewer, as exact text."""
    calls = fake_crew(suggest_all())
    c = api(who)
    shown = c.ok("POST", "/suggestions")
    shown.pop("trace_id")
    funnel = api("ada").ok("GET", "/admin/metrics")["funnel"]
    return json.dumps(
        [calls[0]["inputs"], shown, c.ok("GET", "/discover"), c.ok("GET", "/directory"), funnel]
    )


@pytest.mark.parametrize("who", ["sam", "lily", "mei"])
def test_ac025_suggestions_discover_and_metrics_are_identical_with_notes(
    api: ApiFactory, fake_crew: FakeCrew, who: str
) -> None:
    without = observe(api, fake_crew, who)
    for author in ("sam", "lily"):
        c = api(author)
        c.ok("POST", f"{BASE}/notes", {"text": f"{CANARY} marketing exports Mei Ravi"}, 201)
        c.ok("POST", f"{BASE}/items", {"text": f"{CANARY} ask about pricing"}, 201)
        c.ok("GET", "/journal/reflection")
        c.ok("GET", f"{BASE}/prep")
        c.post("/journal/export", {"format": "json", "confirm": True})
    assert observe(api, fake_crew, who) == without


# --- CR-026 ----------------------------------------------------------------------------


def logs(caplog: pytest.LogCaptureFixture, capfd: pytest.CaptureFixture[str]) -> str:
    out, err = capfd.readouterr()
    formatted = [logging.Formatter().format(r) for r in caplog.records]
    return "\n".join([*formatted, out, err])


def test_cr026_no_note_text_in_any_log_across_success_failure_and_crash(
    api: ApiFactory,
    caplog: pytest.LogCaptureFixture,
    capfd: pytest.CaptureFixture[str],
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
) -> None:
    caplog.set_level(logging.DEBUG)
    logging.getLogger("sqlalchemy.engine").setLevel(logging.INFO)  # the worst case: SQL echo
    sam = api("sam")
    note = sam.ok("POST", f"{BASE}/notes", {"text": CANARY}, 201)["id"]
    sam.ok("POST", f"{BASE}/items", {"text": CANARY}, 201)
    sam.ok("PUT", f"{BASE}/notes/{note}", {"text": f"{CANARY} twice"})
    for path in (f"{BASE}/journal", f"{BASE}/prep", "/journal/past", "/journal/reflection"):
        sam.ok("GET", path)
    for fmt in ("md", "json"):
        assert sam.post("/journal/export", {"format": fmt, "confirm": True}).status_code == 200
    sam.error("POST", f"{BASE}/notes", 422, {"text": CANARY * 300})  # validation
    sam.error("POST", f"{BASE}/notes", 422, {"text": CANARY, CANARY: CANARY})
    sam.http.post(f"{BASE}/notes", content=f'{{"text": "{CANARY}', headers={
        "content-type": "application/json"})  # fmt: skip

    def crash(_row: object, value: str) -> None:
        raise ValueError(f"cannot handle {value}")

    with monkeypatch.context() as m:  # an exception whose message holds the text
        m.setattr(journal, "_write_text", crash)
        err = sam.error("POST", f"{BASE}/notes", 500, {"text": CANARY})
    assert err["code"] == "internal_error" and CANARY not in json.dumps(err)
    with monkeypatch.context() as m:  # a database error on the same path
        m.setattr(journal, "_write_text", lambda row, value: setattr(row, "key_id", None))
        sam.error("POST", f"{BASE}/notes", 500, {"text": CANARY})
    text_out = logs(caplog, capfd)
    assert CANARY not in text_out
    assert "journal path failed error=ValueError trace_id=" in text_out
    assert "journal path failed error=IntegrityError trace_id=" in text_out
    with new_session() as db:
        for row in db.scalars(select(ModelTrace)):
            assert CANARY not in str(vars(row))


def test_other_paths_still_log_a_traceback(
    api: ApiFactory, caplog: pytest.LogCaptureFixture, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.services import connections

    def crash(*_a: object) -> None:
        raise ValueError("ordinary failure")

    monkeypatch.setattr(connections, "list_connections", crash)
    with pytest.raises(ValueError):
        api("sam").get("/connections")
    assert "ordinary failure" in "\n".join(logging.Formatter().format(r) for r in caplog.records)


def test_cr026_database_errors_hide_their_parameters() -> None:
    assert get_engine().hide_parameters is True
    with new_session() as db, pytest.raises(IntegrityError) as err:
        db.add(User(id=UUID(uid("sam")), display_name=CANARY, persona_blurb=CANARY))
        db.flush()
    assert "[SQL parameters hidden due to hide_parameters=True]" in str(err.value)


def test_cr026_journal_responses_are_no_store_errors_included(api: ApiFactory) -> None:
    sam = api("sam")
    for path in (f"{BASE}/journal", f"{BASE}/prep", "/journal/past", "/journal/reflection",
                 f"/connections/{uid('none')}/journal"):  # fmt: skip
        assert sam.get(path).headers["cache-control"] == "no-store", path
    assert sam.post(f"{BASE}/notes", {"text": ""}).headers["cache-control"] == "no-store"
    assert api(None).get(f"{BASE}/journal").headers["cache-control"] == "no-store"


def test_journal_paths_use_no_model(api: ApiFactory, monkeypatch: pytest.MonkeyPatch) -> None:
    def refuse(*_a: object, **_k: object) -> None:
        raise AssertionError("a journal path reached the model layer")

    monkeypatch.setattr(runtime, "run_crew", refuse)
    monkeypatch.setattr(controls, "reserve", refuse)
    sam = api("sam")
    sam.ok("POST", f"{BASE}/notes", {"text": "n"}, 201)
    for path in (f"{BASE}/journal", f"{BASE}/prep", "/journal/past", "/journal/reflection"):
        sam.ok("GET", path)
    assert sam.post("/journal/export", {"format": "md", "confirm": True}).status_code == 200
    with new_session() as db:
        assert db.scalar(text("select count(*) from model_traces")) == 0
