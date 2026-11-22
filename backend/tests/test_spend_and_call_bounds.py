"""CR-010 and CR-005 under load: the SEC-001 concurrency probe and the EV-002 call bound.

SEC-001: the rate limit, the spend cap and the per-user in-flight guard must hold when many
requests arrive at once, and a timed-out call is either cancelled or charged. EV-002: one
request never sends a third `/messages` call, including through CrewAI's own conversion
retry. No test here reaches the network: the crew is a stand-in, or real CrewAI runs against
a fake HTTP transport.
"""

import json
import threading
import time
from collections.abc import Callable
from decimal import Decimal
from typing import Any
from uuid import UUID, uuid4

import httpx
import pytest
from sqlalchemy import func, select, text, update

from app.ai import controls, profile_assistant
from app.ai.guardrails import check_draft
from app.ai.schemas import ProfileDraftOut
from app.crews import runtime
from app.crews.runtime import CallStats, CrewRun
from app.crews.runtime import run_crew as real_run_crew
from app.db.models import ModelTrace
from app.db.session import new_session
from tests.helpers import Api, uid
from tests.test_ai import suggest_all

ApiFactory = Callable[..., Api]
FakeCrew = Callable[..., list[dict[str, Any]]]
SUGGEST_WORST = runtime.worst_case_cost("suggest_v1")


def burst(clients: list[Api], path: str, body: Any = None) -> list[dict[str, Any]]:
    """Send one request per client at the same moment; return the JSON bodies."""
    gate = threading.Barrier(len(clients))
    out: list[dict[str, Any]] = []
    lock = threading.Lock()

    def hit(c: Api) -> None:
        gate.wait()
        response = c.post(path, body)
        assert response.status_code == 200, response.text
        with lock:
            out.append(response.json())

    threads = [threading.Thread(target=hit, args=(c,)) for c in clients]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    return out


def uid_of(persona: str) -> UUID:
    return UUID(uid(persona))


def rows() -> list[ModelTrace]:
    with new_session() as db:
        return list(db.scalars(select(ModelTrace).order_by(ModelTrace.created_at)))


def spent() -> Decimal:
    with new_session() as db:
        return Decimal(db.scalar(select(func.coalesce(func.sum(ModelTrace.cost_usd), 0))))


# --- SEC-001: concurrency -------------------------------------------------------------


def test_sec001_fifteen_concurrent_requests_from_one_user_stay_within_the_limit(
    fake_crew: FakeCrew,
) -> None:
    """The security probe as a regression test: 15 at once from one user, at most 10 calls.
    In practice one runs and the rest are refused while it is in flight."""
    calls = fake_crew(suggest_all(), before_return=lambda: time.sleep(1.0))
    bodies = burst([Api("mei") for _ in range(15)], "/suggestions")
    assert len(calls) <= controls.RATE_LIMIT_PER_HOUR
    assert len(calls) == 1  # one request per user and action in flight
    refused = [b for b in bodies if b["status"] == "fallback"]
    assert len(refused) == 14
    assert {b["fallback"]["code"] for b in refused} == {"ai_unavailable"}
    assert all(b["filter_results"]["people"] for b in refused)  # MC-005: never an empty page
    # refusals are not traced and do not use up the hourly allowance
    assert [r.outcome for r in rows()] == ["ok"]


def test_sec001_rate_limit_counts_reservations_and_holds_after_a_burst(
    fake_crew: FakeCrew,
) -> None:
    fake_crew(suggest_all())
    mei = Api("mei")
    for _ in range(9):
        assert mei.ok("POST", "/suggestions")["status"] == "ok"
    calls = fake_crew(suggest_all(), before_return=lambda: time.sleep(0.5))
    burst([Api("mei") for _ in range(5)], "/suggestions")
    assert len(calls) == 1  # the tenth request; the other four were refused while it ran
    limited = mei.ok("POST", "/suggestions")
    assert limited["fallback"]["code"] == "rate_limited" and len(calls) == 1
    assert len([r for r in rows() if r.user_id == uid_of("mei")]) == 10


def test_sec001_near_the_spend_cap_a_burst_overshoots_by_at_most_one_worst_case(
    fake_crew: FakeCrew,
) -> None:
    fake_crew(suggest_all(), cost=19.99)
    Api("mei").ok("POST", "/suggestions")
    calls = fake_crew(suggest_all(), cost=0.05, before_return=lambda: time.sleep(1.0))
    personas = ["ravi", "sam", "dee", "felix", "grace", "ken", "tom", "lily"]
    bodies = burst([Api(p) for p in personas], "/suggestions")
    assert len(calls) == 1  # the first reservation takes the remaining budget
    codes = sorted(b["fallback"]["code"] for b in bodies if b["status"] == "fallback")
    assert codes == ["ai_budget_exhausted"] * 7
    assert spent() <= Decimal("19.99") + Decimal(str(SUGGEST_WORST))
    assert spent() == Decimal("20.040000")  # settled at the real cost


def test_sec001_assistant_drafts_are_serialised_per_user(fake_crew: FakeCrew) -> None:
    from tests.test_ai import DRAFT

    calls = fake_crew(DRAFT, before_return=lambda: time.sleep(1.0))
    bodies = burst([Api("tom") for _ in range(5)], "/me/profile/draft", {"text": "I sell tea."})
    assert len(calls) == 1
    assert sorted(b["status"] for b in bodies) == ["draft"] + ["fallback"] * 4


def test_sec001_one_users_suggestion_does_not_block_their_draft(fake_crew: FakeCrew) -> None:
    """The guard is per user and action: the two crews are independent."""
    with new_session() as db:
        db.add(ModelTrace(trace_id="t-pending", crew="suggestion", task_id="suggest_v1",
                          model="claude-sonnet-5-5", effort="low", user_id=uid_of("tom"),
                          outcome="pending", cost_usd=Decimal("0.16")))  # fmt: skip
        db.commit()
    from tests.test_ai import DRAFT

    fake_crew(DRAFT)
    assert Api("tom").ok("POST", "/me/profile/draft", {"text": "I sell tea."})["status"] == "draft"
    assert Api("tom").ok("POST", "/suggestions")["fallback"]["code"] == "ai_unavailable"


def test_sec001_global_in_flight_cap_and_stale_reservations(fake_crew: FakeCrew) -> None:
    calls = fake_crew(suggest_all())
    others = ["ravi", "sam", "dee", "felix", "grace", "ken", "tom", "lily"]
    with new_session() as db:
        for p in others:
            db.add(ModelTrace(trace_id=f"t-{p}", crew="suggestion", task_id="suggest_v1",
                              model="claude-sonnet-5-5", effort="low", user_id=uid_of(p),
                              outcome="pending", cost_usd=Decimal("0.1")))  # fmt: skip
        db.commit()
    body = Api("mei").ok("POST", "/suggestions")
    assert body["fallback"]["code"] == "ai_unavailable" and calls == []
    # A crashed worker cannot lock anyone out: old reservations stop blocking ...
    with new_session() as db:
        db.execute(
            update(ModelTrace)
            .where(ModelTrace.outcome == "pending")
            .values(created_at=text("now() - interval '200 seconds'"))
        )
        db.commit()
    assert Api("mei").ok("POST", "/suggestions")["status"] == "ok" and len(calls) == 1
    # ... but their reserved cost stays charged
    assert spent() == Decimal("0.8") + Decimal("0.01")


def install_run(monkeypatch: pytest.MonkeyPatch, run: CrewRun) -> dict[str, Any]:
    seen: dict[str, Any] = {}

    def fake(task_id: str, inputs: Any, output_model: Any, guard: Any, **kw: Any) -> CrewRun:
        seen.update(kw)
        return run

    monkeypatch.setattr(runtime, "run_crew", fake)
    return seen


def test_sec001_a_timed_out_call_that_is_still_running_is_charged_then_settled(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    run = CrewRun(task_id="suggest_v1", model="claude-sonnet-5-5", effort="low",
                  failure="timeout", running_late=True, stats=CallStats(model_calls=1))  # fmt: skip
    seen = install_run(monkeypatch, run)
    body = Api("mei").ok("POST", "/suggestions")
    assert body["fallback"]["code"] == "ai_timeout"
    [row] = rows()
    assert row.outcome == "fallback" and row.cost_usd == Decimal(str(round(SUGGEST_WORST, 6)))
    assert row.cost_usd > 0  # never a US$0 record for a call that may be billed
    seen["on_late"](0.031, CallStats(model_calls=2, input_tokens=9000, output_tokens=800))
    [row] = rows()
    assert row.cost_usd == Decimal("0.031") and row.model_calls == 2


def test_sec001_a_cancelled_or_refused_call_costs_nothing(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    cancelled = CrewRun(task_id="suggest_v1", model="claude-sonnet-5-5", effort="low",
                        failure="timeout")  # fmt: skip
    install_run(monkeypatch, cancelled)
    assert Api("mei").ok("POST", "/suggestions")["fallback"]["code"] == "ai_timeout"
    [row] = rows()
    assert row.cost_usd == 0 and row.model_calls == 0  # queued, cancelled, never sent
    busy = CrewRun(task_id="suggest_v1", model="claude-sonnet-5-5", effort="low", failure="busy")
    install_run(monkeypatch, busy)
    failures = len(controls.breaker._failures)
    body = Api("ravi").ok("POST", "/suggestions")
    assert body["fallback"]["code"] == "ai_unavailable"
    assert len(rows()) == 1  # the process queue was full: reservation released, no trace
    assert len(controls.breaker._failures) == failures  # a full queue is not a model failure


def test_sec001_an_unexpected_error_after_the_call_still_charges_the_reservation(
    fake_crew: FakeCrew,
) -> None:
    def boom() -> None:
        raise RuntimeError("display failed")

    fake_crew(suggest_all(), before_return=boom)
    with pytest.raises(RuntimeError):
        Api("mei").post("/suggestions")
    [row] = rows()
    assert row.outcome == "fallback" and row.cost_usd >= Decimal(str(round(SUGGEST_WORST, 6)))


def test_sec001_no_candidates_releases_the_reservation(
    monkeypatch: pytest.MonkeyPatch, fake_crew: FakeCrew
) -> None:
    from app.ai import suggestions
    from app.ai.guardrails import SuggestionContext

    calls = fake_crew(suggest_all())
    monkeypatch.setattr(
        suggestions, "build_context", lambda db, actor: (SuggestionContext({}, {}, {}), {}, {})
    )
    assert Api("mei").ok("POST", "/suggestions")["fallback"]["code"] == "no_candidates"
    assert calls == [] and rows() == []


def test_worst_case_reservation_covers_two_full_calls() -> None:
    assert runtime.worst_case_cost("suggest_v1") == pytest.approx(0.16)
    assert runtime.worst_case_cost("draft_profile_v1") == pytest.approx(0.045)


# --- Real CrewAI against a fake HTTP transport (no network) ----------------------------

GOOD = {"interests": [], "challenges": [{"tag": "pricing", "evidence": "pricing"}],
        "looking_for": [], "industry": None, "summary": "Sells tea."}  # fmt: skip
BAD = {"interests": [{"tag": "not_a_tag", "evidence": "tea"}], "challenges": [],
       "looking_for": [], "industry": None, "summary": "Sells tea."}  # fmt: skip
TEXT = "I sell tea and struggle with pricing."


@pytest.fixture
def anthropic_stub(monkeypatch: pytest.MonkeyPatch) -> Callable[..., list[str]]:
    """Answer every Anthropic request in-process with `output`; return the paths sent."""

    def install(output: dict[str, Any], delay: float = 0.0) -> list[str]:
        sent: list[str] = []

        def handle(self: Any, request: httpx.Request) -> httpx.Response:
            sent.append(request.url.path)
            if delay:
                time.sleep(delay)
            body = json.loads(request.content or b"{}")
            tools = body.get("tools")
            if tools:
                content = [{"type": "tool_use", "id": "t1", "name": tools[0]["name"],
                            "input": output}]  # fmt: skip
            else:
                content = [{"type": "text", "text": json.dumps(output)}]
            payload = {"id": "m1", "type": "message", "role": "assistant",
                       "model": body.get("model", "x"), "content": content,
                       "stop_reason": "tool_use" if tools else "end_turn", "stop_sequence": None,
                       "usage": {"input_tokens": 1000, "output_tokens": 100}}  # fmt: skip
            return httpx.Response(200, json=payload, request=request)

        monkeypatch.setattr(httpx.HTTPTransport, "handle_request", handle)
        return sent

    return install


def kickoff(**kw: Any) -> CrewRun:
    inputs = profile_assistant._inputs(TEXT)
    return real_run_crew(
        "draft_profile_v1", inputs, ProfileDraftOut, lambda o: check_draft(o, TEXT), **kw
    )


def messages(sent: list[str]) -> int:
    return sum(p.rstrip("/").endswith("/messages") for p in sent)


def test_ev002_crewai_conversion_retries_never_send_a_third_call(
    anthropic_stub: Callable[..., list[str]],
) -> None:
    """Before the fix this sent 3 `/messages` calls (evals.md EV-002, S02)."""
    sent = anthropic_stub(BAD)
    run = kickoff()
    assert messages(sent) == 2 and run.stats.model_calls == 2
    assert run.stats.blocked_calls >= 1 and run.failure == "call_budget"
    assert run.guarded is None and run.cost_usd > 0


def test_ev002_a_valid_answer_uses_one_call(anthropic_stub: Callable[..., list[str]]) -> None:
    sent = anthropic_stub(GOOD)
    run = kickoff()
    assert run.failure is None and messages(sent) == 1 and run.stats.blocked_calls == 0
    assert [t.value for t in run.guarded.value.challenges] == ["pricing"]


def test_sec001_runtime_queue_is_bounded(
    monkeypatch: pytest.MonkeyPatch, anthropic_stub: Callable[..., list[str]]
) -> None:
    sent = anthropic_stub(GOOD)
    monkeypatch.setattr(runtime, "_slots", threading.BoundedSemaphore(1))
    runtime._slots.acquire()
    run = kickoff()
    assert run.failure == "busy" and sent == []


def test_sec001_runtime_timeout_running_is_flagged_and_settled_late(
    monkeypatch: pytest.MonkeyPatch, anthropic_stub: Callable[..., list[str]]
) -> None:
    anthropic_stub(GOOD, delay=1.5)
    monkeypatch.setattr(runtime, "TIMEOUT_SECONDS", 0.5)
    late: dict[str, Any] = {}
    done = threading.Event()

    def on_late(cost: float, stats: CallStats) -> None:
        late.update(cost=cost, calls=stats.model_calls)
        done.set()

    run = kickoff(on_late=on_late)
    assert run.failure == "timeout" and run.running_late
    assert done.wait(30) and late["cost"] > 0 and late["calls"] >= 1


def test_sec001_runtime_timeout_while_queued_is_cancelled(
    monkeypatch: pytest.MonkeyPatch, anthropic_stub: Callable[..., list[str]]
) -> None:
    from concurrent.futures import ThreadPoolExecutor

    sent = anthropic_stub(GOOD)
    pool = ThreadPoolExecutor(max_workers=1)
    release = threading.Event()
    pool.submit(release.wait, 30)  # the only worker is busy
    monkeypatch.setattr(runtime, "_executor", pool)
    monkeypatch.setattr(runtime, "TIMEOUT_SECONDS", 0.3)
    try:
        run = kickoff(on_late=lambda *_: pytest.fail("a cancelled call has nothing to settle"))
        assert run.failure == "timeout" and not run.running_late and sent == []
    finally:
        release.set()
        pool.shutdown(wait=True)


def test_trace_id_is_unique_per_reservation() -> None:
    """Reservations are rows: two requests never share one (guards the update-in-place)."""
    a = controls.reserve(uid_of("mei"), "suggestion", "suggest_v1", uuid4().hex)
    b = controls.reserve(uid_of("ravi"), "suggestion", "suggest_v1", uuid4().hex)
    assert isinstance(a, controls.Reservation) and isinstance(b, controls.Reservation)
    assert a.row_id != b.row_id
    controls.release(a)
    controls.release(b)
    assert rows() == []
