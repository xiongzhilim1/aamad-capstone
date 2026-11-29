"""The relationship journal: the only module that reads or writes journal rows (CR-018, CR-020).

Every query filters on the session actor as author. Nothing here may be imported by
suggestions, discovery, people or admin (MN-018); `tests/test_journal_isolation.py` checks it.
"""

from uuid import UUID

from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.db.models import JournalItem, JournalNote


def delete_all(db: Session, author_id: UUID, connection_id: UUID) -> int:
    """Hard-delete the author's notes and items for one connection; returns how many."""
    deleted = 0
    for model in (JournalNote, JournalItem):
        result = db.execute(
            delete(model)
            .where(model.author_id == author_id, model.connection_id == connection_id)
            .returning(model.id)
        )
        deleted += len(result.all())
    return deleted
