"""integration.md D-2: a reseed keeps the model-call log unless asked to wipe it."""

from decimal import Decimal

from sqlalchemy import func, select

from app import seed
from app.db.models import ModelTrace
from app.db.session import new_session


def _add_trace() -> None:
    with new_session() as db:
        db.add(ModelTrace(trace_id="t1", crew="suggestion", task_id="suggest", model="m",
                          effort="low", user_id=seed.sid("mei"), outcome="ok",
                          cost_usd=Decimal("0.011")))  # fmt: skip
        db.commit()


def _traces() -> int:
    with new_session() as db:
        return db.scalar(select(func.count()).select_from(ModelTrace)) or 0


def test_reset_keeps_the_model_call_log_when_asked() -> None:
    _add_trace()
    with new_session() as db:
        seed.reset(db, keep_traces=True)
        db.commit()
    assert _traces() == 1
    with new_session() as db:
        seed.reset(db)
        db.commit()
    assert _traces() == 0
