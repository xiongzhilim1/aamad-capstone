"""Runtime controls around the two model calls: rate limit, spend breaker, circuit breaker,
and the per-request trace (CR-010, CR-013, SAD Production Shape).

Concurrency (SEC-001, 2026-11-22): the checks and the trace row are one atomic reservation.
`reserve` takes a Postgres transaction-scoped advisory lock, re-reads usage, and inserts a
`pending` trace row carrying the worst-case cost of the request before any model call.
Concurrent requests therefore see each other: the rate limit counts the reservation, the
spend check counts the reserved cost, and a second request from the same user and action
is refused while the first is in flight. `write_trace` settles the row with the real usage.
The state lives in the database, so it holds across processes and uvicorn workers.
"""

import json
import logging
import threading
import time
from collections import deque
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from pathlib import Path
from uuid import UUID

from sqlalchemy import delete, func, select, text, update
from sqlalchemy.orm import Session

from app.ai.schemas import Dropped
from app.api.schemas.common import AiFallback
from app.crews import runtime
from app.crews.runtime import CallStats, CrewRun
from app.db.models import ModelTrace
from app.db.session import new_session
from app.settings import get_settings

log = logging.getLogger("app.ai")

RATE_LIMIT_PER_HOUR = 10  # per user, per action (OQ-A04)
BREAKER_FAILURES = 5
BREAKER_WINDOW_SECONDS = 5 * 60
BREAKER_OPEN_SECONDS = 10 * 60
PENDING = "pending"
# A reservation older than this no longer blocks the user or the in-flight cap (a crashed
# worker cannot lock anyone out), but its reserved cost stays charged. Covers the SDK's own
# retries of a timed-out call (20 s x 3 attempts x 2 calls).
STALE_SECONDS = 180
MAX_IN_FLIGHT = 8  # model requests in flight across all users and processes (SEC-001)
_LOCK_KEY = 0x5043_4352  # pg_advisory_xact_lock key that serialises reservations

MESSAGES = {
    "ai_unavailable": "This didn't work just now. Nothing was lost.",
    "ai_timeout": "This took too long, so we stopped. Nothing was lost.",
    "ai_budget_exhausted": "AI help is switched off for this demo because its budget is used up.",
    "rate_limited": "You've used {limit} of these this hour.",
    "no_candidates": "There is nobody to suggest yet. Try the filters, or check back later.",
}


class CircuitBreaker:
    """5 consecutive model failures within 5 minutes switch the AI off for 10 minutes."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._failures: deque[float] = deque(maxlen=BREAKER_FAILURES)
        self._open_until = 0.0

    def is_open(self) -> bool:
        return time.monotonic() < self._open_until

    def record(self, ok: bool) -> None:
        with self._lock:
            if ok:
                self._failures.clear()
                return
            now = time.monotonic()
            self._failures.append(now)
            full = len(self._failures) == BREAKER_FAILURES
            if full and now - self._failures[0] <= BREAKER_WINDOW_SECONDS:
                self._open_until = now + BREAKER_OPEN_SECONDS
                self._failures.clear()
                log.error("AI circuit breaker opened for %ss", BREAKER_OPEN_SECONDS)

    def reset(self) -> None:
        with self._lock:
            self._failures.clear()
            self._open_until = 0.0


breaker = CircuitBreaker()


def fallback(code: str, retry_at: datetime | None = None) -> AiFallback:
    message = MESSAGES[code].format(limit=RATE_LIMIT_PER_HOUR)
    return AiFallback(code=code, message=message, retry_at=retry_at)


@dataclass
class Reservation:
    """A `pending` trace row that holds a request's place and worst-case cost (SEC-001)."""

    row_id: UUID
    trace_id: str
    crew: str
    task_id: str
    user_id: UUID
    reserved_usd: float
    settled: bool = False
    called: bool = False  # a model call was attempted, so the row must be settled, not released


def _check(db: Session, user_id: UUID, crew: str) -> tuple[AiFallback, bool] | None:
    """The checks that run before any model call, under the reservation lock. Each fails
    closed: no call is made. Returns the fallback and whether to write a trace for it."""
    settings = get_settings()
    if not settings.anthropic_api_key:
        return fallback("ai_unavailable"), True
    # Reserved costs of pending requests count, so a burst cannot all pass (SEC-001).
    spent = db.scalar(select(func.coalesce(func.sum(ModelTrace.cost_usd), 0))) or Decimal(0)
    if float(spent) >= settings.ai_spend_cap_usd:
        log.error("AI spend cap reached: AI is off (CR-010)")
        return fallback("ai_budget_exhausted"), True
    now: datetime = db.execute(select(func.now())).scalar_one()
    since = now - timedelta(hours=1)
    mine = (ModelTrace.user_id == user_id, ModelTrace.crew == crew)
    used = db.scalars(
        select(ModelTrace.created_at)
        .where(*mine, ModelTrace.created_at > since)
        .order_by(ModelTrace.created_at)
    ).all()
    if len(used) >= RATE_LIMIT_PER_HOUR:  # reservations count at reservation time
        return fallback("rate_limited", used[-RATE_LIMIT_PER_HOUR] + timedelta(hours=1)), False
    fresh = now - timedelta(seconds=STALE_SECONDS)
    live = (ModelTrace.outcome == PENDING, ModelTrace.created_at > fresh)
    if db.scalar(select(func.count()).where(*mine, *live)):
        return fallback("ai_unavailable"), False  # one request at a time per user and action
    if (db.scalar(select(func.count()).where(*live)) or 0) >= MAX_IN_FLIGHT:
        log.warning("AI in-flight cap reached (%s): request refused", MAX_IN_FLIGHT)
        return fallback("ai_unavailable"), False
    if breaker.is_open():
        return fallback("ai_unavailable"), True
    return None


def free_connection(db: Session) -> None:
    """End the request's read-only transaction so its pooled connection goes back to the
    pool. The AI paths write nothing through the request session, so this changes no data.
    Called before `reserve`, before the model call and before the trace write: a thread then
    holds at most one connection at a time, so a burst cannot starve the pool, and no
    connection sits idle for the length of a model call (SEC-001)."""
    db.commit()


def reserve(user_id: UUID, crew: str, task_id: str, trace_id: str) -> Reservation | AiFallback:
    """Check and reserve atomically, in a short transaction of its own (SEC-001).

    Refusals because of a rate limit or a request already in flight are not traced, so they
    never consume the hourly allowance. Other refusals write a fallback trace (CR-013).
    """
    settings = get_settings()
    reserved = round(runtime.worst_case_cost(task_id), 6)
    with new_session() as db:
        db.execute(text("SELECT pg_advisory_xact_lock(:k)"), {"k": _LOCK_KEY})
        blocked = _check(db, user_id, crew)
        if blocked is None:
            row = ModelTrace(
                trace_id=trace_id, crew=crew, task_id=task_id, model=runtime.model_for(task_id),
                effort=settings.ai_effort, user_id=user_id, outcome=PENDING,
                cost_usd=Decimal(str(reserved)),
            )  # fmt: skip
            db.add(row)
            db.flush()
            row_id = row.id
        db.commit()
    if blocked is not None:
        fb, traced = blocked
        if traced:
            write_trace(
                trace_id=trace_id, crew=crew, user_id=user_id, run=None, outcome="fallback",
                fallback_code=fb.code, task_id=task_id,
            )  # fmt: skip
        return fb
    return Reservation(row_id, trace_id, crew, task_id, user_id, reserved)


def release(res: Reservation) -> None:
    """Drop a reservation when no model call was attempted (no candidates, assembly error,
    process queue full). Nothing was spent, so nothing is charged or counted."""
    if res.settled:
        return
    res.settled = True
    try:
        with new_session() as db:
            db.execute(
                delete(ModelTrace).where(ModelTrace.id == res.row_id, ModelTrace.outcome == PENDING)
            )
            db.commit()
    except Exception:  # noqa: BLE001 - a stale reservation expires on its own
        log.exception("ALERT reservation could not be released trace_id=%s", res.trace_id)


def finish(res: Reservation) -> None:
    """Safety net after the request: a reservation left pending by an unexpected error is
    settled as a fallback if a call was attempted (charged), otherwise released."""
    if res.settled:
        return
    if res.called:
        write_trace(
            trace_id=res.trace_id, crew=res.crew, user_id=res.user_id, run=None,
            outcome="fallback", fallback_code="ai_unavailable", task_id=res.task_id,
            reservation=res, keep_reserved_cost=True,
        )  # fmt: skip
    else:
        release(res)


def settle_late(res: Reservation, cost: float, stats: CallStats) -> None:
    """A timed-out worker finished after the response was sent. Until now the row carried
    the reserved worst case; it is replaced with the real usage (SEC-001)."""
    with new_session() as db:
        row = db.get(ModelTrace, res.row_id)
        if row is None:
            return
        row.cost_usd = Decimal(str(round(cost, 6)))
        row.model_calls = stats.model_calls
        row.input_tokens = stats.input_tokens + stats.cache_read_tokens + stats.cache_write_tokens
        row.output_tokens = stats.output_tokens
        db.commit()
    _append_line({"trace_id": res.trace_id, "late_settle": True, "cost_usd": round(cost, 6),
                  "model_calls": stats.model_calls})  # fmt: skip


def failure_code(run: CrewRun) -> str:
    return "ai_timeout" if run.failure == "timeout" else "ai_unavailable"


def write_trace(
    *,
    trace_id: str,
    crew: str,
    user_id: UUID,
    run: CrewRun | None,
    outcome: str,
    fallback_code: str | None = None,
    input_ids: list[str] | None = None,
    output_ids: list[str] | None = None,
    dropped: list[Dropped] | None = None,
    task_id: str = "",
    reservation: Reservation | None = None,
    keep_reserved_cost: bool = False,
) -> None:
    """One decision-log record per AI request: ids, counts, cost and latency; never profile
    content or prompt text (CR-013). Written in its own transaction so it survives a failed
    request. With a reservation, its `pending` row is settled in place; a run that timed out
    while still running is charged at least the reserved worst case (SEC-001). Fails open:
    a logging error is reported but does not block the user (the reservation then stays
    charged at its worst case)."""
    settings = get_settings()
    cost = round(run.cost_usd, 6) if run else 0.0
    if reservation is not None and (keep_reserved_cost or (run is not None and run.running_late)):
        cost = max(cost, reservation.reserved_usd)
    record = {
        "trace_id": trace_id,
        "crew": crew,
        "task_id": run.task_id if run else task_id,
        "model": run.model if run else "",
        "effort": run.effort if run else settings.ai_effort,
        "user_id": str(user_id),
        "outcome": outcome,
        "fallback_code": fallback_code,
        "input_ids": input_ids or [],
        "output_ids": output_ids or [],
        "dropped": [f"{d.item}:{d.reason}" for d in dropped or []],
        "model_calls": run.stats.model_calls if run else 0,
        "schema_failures": run.schema_failures if run else 0,
        "stop_reason": run.stats.stop_reason if run else None,
        "input_tokens": (
            run.stats.input_tokens + run.stats.cache_read_tokens + run.stats.cache_write_tokens
            if run
            else 0
        ),
        "output_tokens": run.stats.output_tokens if run else 0,
        "cost_usd": cost,
        "latency_ms": run.latency_ms if run else 0,
    }
    if reservation is not None:
        reservation.settled = True
    try:
        with new_session() as db:
            row = dict(record, user_id=user_id, cost_usd=Decimal(str(record["cost_usd"])))
            if reservation is None:
                db.add(ModelTrace(**row))
            else:
                row.pop("trace_id")
                if run is None:
                    row.pop("model")  # keep the model recorded at reservation time
                db.execute(
                    update(ModelTrace).where(ModelTrace.id == reservation.row_id).values(**row)
                )
            db.commit()
        _append_line(
            dict(
                record,
                prompt_sha256=run.stats.prompt_sha256 if run else None,
                failure=run.failure if run else None,
                blocked_calls=run.stats.blocked_calls if run else 0,
                reserved_usd=reservation.reserved_usd if reservation else None,
            )
        )
    except Exception:  # noqa: BLE001 - CR-013 fails open, with an alert
        log.exception("ALERT model trace could not be written trace_id=%s", trace_id)


def _append_line(line: dict[str, object]) -> None:
    directory = Path(get_settings().trace_log_dir)
    directory.mkdir(parents=True, exist_ok=True)
    stamped = dict(line, at=datetime.now(UTC).isoformat(timespec="seconds"))
    with (directory / "model-traces.jsonl").open("a") as handle:
        handle.write(json.dumps(stamped, sort_keys=True) + "\n")


def set_review_outcome(db: Session, trace_id: str | None, outcome: str) -> None:
    """Record whether the author accepted or discarded an assistant draft (aggregate view)."""
    if not trace_id:
        return
    row = db.scalar(select(ModelTrace).where(ModelTrace.trace_id == trace_id))
    if row is not None:
        row.review_outcome = outcome
