"""CR-019: journal text is sealed with AES-256-GCM, bound to its row, and fails closed."""

import ast
import base64
import os
from collections.abc import Iterator
from dataclasses import replace
from pathlib import Path
from uuid import uuid4

import pytest

from app import crypto
from app.crypto import JournalKeyError, Place, Unreadable, seal, unseal
from app.main import create_app
from app.settings import get_settings

PLACE = Place("journal_notes", uuid4(), uuid4(), uuid4())
TEXT = "Met at the 茶餐廳 ☕\nAsk about the lease"


def key() -> str:
    return base64.b64encode(os.urandom(32)).decode()


@pytest.fixture
def keys(monkeypatch: pytest.MonkeyPatch) -> Iterator[pytest.MonkeyPatch]:
    yield monkeypatch
    monkeypatch.undo()
    get_settings.cache_clear()


def use(monkeypatch: pytest.MonkeyPatch, value: str) -> None:
    monkeypatch.setenv("JOURNAL_KEYS", value)
    get_settings.cache_clear()


def test_round_trip_and_a_fresh_nonce_per_write() -> None:
    a, b = seal(TEXT, PLACE), seal(TEXT, PLACE)
    assert unseal(a.body, a.key_id, PLACE) == unseal(b.body, b.key_id, PLACE) == TEXT
    assert a.body != b.body and a.body[:12] != b.body[:12]
    assert b"lease" not in a.body


@pytest.mark.parametrize("field", ["table", "row_id", "author_id", "connection_id"])
def test_a_moved_ciphertext_cannot_be_read(field: str) -> None:
    sealed = seal(TEXT, PLACE)
    other = replace(PLACE, **{field: "journal_items" if field == "table" else uuid4()})
    with pytest.raises(Unreadable):
        unseal(sealed.body, sealed.key_id, other)


@pytest.mark.parametrize("size", [0, 5, 12, 20])
def test_a_truncated_or_altered_body_cannot_be_read(size: int) -> None:
    sealed = seal(TEXT, PLACE)
    altered = sealed.body[:-1] + bytes([sealed.body[-1] ^ 1])
    for body in (sealed.body[:size], altered):
        with pytest.raises(Unreadable):
            unseal(body, sealed.key_id, PLACE)


def test_rotation_and_wrong_key(keys: pytest.MonkeyPatch) -> None:
    old, new = key(), key()
    use(keys, f"1:{old}")
    first = seal(TEXT, PLACE)
    use(keys, f"2:{new},1:{old}")  # highest id encrypts, whatever the order
    second = seal(TEXT, PLACE)
    assert (first.key_id, second.key_id) == (1, 2)
    assert unseal(first.body, 1, PLACE) == unseal(second.body, 2, PLACE) == TEXT
    use(keys, f"10:{new},9:{old}")
    assert seal(TEXT, PLACE).key_id == 10  # numeric, not alphabetical
    use(keys, f"2:{new}")  # the old key was dropped
    with pytest.raises(Unreadable):
        unseal(first.body, 1, PLACE)
    use(keys, f"1:{key()}")  # same id, wrong key
    with pytest.raises(Unreadable):
        unseal(first.body, 1, PLACE)


BAD = {
    "missing": "",
    "blank": "  ",
    "no id": key(),
    "not a number": f"a:{key()}",
    "negative": f"-1:{key()}",
    "not base64": "1:!!!not-base64!!!",
    "too short": f"1:{base64.b64encode(os.urandom(16)).decode()}",
    "too long": f"1:{base64.b64encode(os.urandom(33)).decode()}",
    "duplicate id": f"1:{key()},1:{key()}",
    "trailing comma": f"1:{key()},",
}


@pytest.mark.parametrize("value", BAD.values(), ids=BAD.keys())
def test_the_backend_refuses_to_boot_and_never_prints_the_key(
    keys: pytest.MonkeyPatch, value: str
) -> None:
    use(keys, value)
    with pytest.raises(JournalKeyError) as err:
        create_app()
    for part in value.replace(",", ":").split(":"):
        if len(part) > 6:
            assert part not in str(err.value)
    assert "SecretStr" in repr(get_settings().journal_keys)


def test_only_crypto_reads_the_keys() -> None:
    root = Path(crypto.__file__).parent
    users = set()
    for path in root.rglob("*.py"):
        for node in ast.walk(ast.parse(path.read_text())):
            name = node.attr if isinstance(node, ast.Attribute) else None
            if name == "journal_keys" or (
                isinstance(node, ast.Constant) and node.value == "JOURNAL_KEYS"
            ):
                users.add(path.relative_to(root).as_posix())
    assert users == {"crypto.py"}
