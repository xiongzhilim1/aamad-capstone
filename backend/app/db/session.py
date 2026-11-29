"""Engine and request-scoped sessions. The backend is the only database client (SAD §4)."""

from collections.abc import Iterator
from functools import lru_cache
from typing import Annotated

from fastapi import Depends
from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.settings import get_settings


@lru_cache
def get_engine() -> Engine:
    # hide_parameters (CR-026): a database error never prints the values of a statement.
    return create_engine(get_settings().database_url, pool_pre_ping=True, hide_parameters=True)


@lru_cache
def _factory() -> sessionmaker[Session]:
    return sessionmaker(bind=get_engine(), expire_on_commit=False)


def new_session() -> Session:
    return _factory()()


def get_db() -> Iterator[Session]:
    """One transaction per request: commit on success, roll back on any error."""
    db = new_session()
    try:
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


# scope="function": commit before the response is sent. FastAPI's default ("request") runs the
# code after `yield` once the response has gone out, so a client that writes and then reads at
# once (join -> reload circle, approve -> reload applicants) could read the pre-commit state.
Db = Annotated[Session, Depends(get_db, scope="function")]
