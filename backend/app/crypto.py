"""Encryption of journal text at rest (CR-019, OQ-15). The only module that reads JOURNAL_KEYS.

AES-256-GCM with a random 96-bit nonce per write. The associated data binds a ciphertext to its
table, row, author and connection, so it cannot be moved to another row. No message here ever
contains key material or plaintext.
"""

import base64
import binascii
import os
from dataclasses import dataclass
from functools import lru_cache
from uuid import UUID

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.settings import get_settings

NONCE_BYTES = 12
KEY_BYTES = 32


class JournalKeyError(RuntimeError):
    """JOURNAL_KEYS is missing or malformed: the backend must not start."""


class Unreadable(Exception):
    """The row cannot be decrypted (unknown key, wrong key, or altered or moved ciphertext)."""


@dataclass(frozen=True)
class Place:
    """Where a ciphertext lives; authenticated with it."""

    table: str
    row_id: UUID
    author_id: UUID
    connection_id: UUID

    def associated_data(self) -> bytes:
        return f"{self.table}|{self.row_id}|{self.author_id}|{self.connection_id}".encode()


@dataclass(frozen=True)
class Sealed:
    body: bytes
    key_id: int


@lru_cache(maxsize=4)
def _parse(raw: str) -> dict[int, AESGCM]:
    """`<id>:<base64 of 32 bytes>`, comma separated. Errors say which entry, never its value."""
    if not raw.strip():
        raise JournalKeyError("JOURNAL_KEYS is not set")
    keys: dict[int, AESGCM] = {}
    for position, entry in enumerate(raw.split(","), 1):
        key_id, colon, encoded = entry.strip().partition(":")
        if not colon or not key_id.isascii() or not key_id.isdecimal() or len(key_id) > 6:
            raise JournalKeyError(f"JOURNAL_KEYS entry {position}: expected <number>:<base64 key>")
        try:
            key = base64.b64decode(encoded, validate=True)
        except (binascii.Error, ValueError):
            raise JournalKeyError(f"JOURNAL_KEYS entry {position}: not valid base64") from None
        if len(key) != KEY_BYTES:
            raise JournalKeyError(f"JOURNAL_KEYS entry {position}: the key must be 32 bytes")
        if int(key_id) in keys:
            raise JournalKeyError(f"JOURNAL_KEYS entry {position}: this key id is used twice")
        keys[int(key_id)] = AESGCM(key)
    return keys


def _keys() -> dict[int, AESGCM]:
    return _parse(get_settings().journal_keys.get_secret_value())


def validate_keys() -> None:
    """Called at startup: no valid key, no service (CR-019 fails closed)."""
    _keys()


def seal(plaintext: str, place: Place) -> Sealed:
    """Encrypt with the highest key id."""
    keys = _keys()
    key_id = max(keys)
    nonce = os.urandom(NONCE_BYTES)
    sealed = keys[key_id].encrypt(nonce, plaintext.encode(), place.associated_data())
    return Sealed(nonce + sealed, key_id)


def unseal(body: bytes, key_id: int, place: Place) -> str:
    key = _keys().get(key_id)
    if key is None:
        raise Unreadable
    try:
        plain = key.decrypt(body[:NONCE_BYTES], body[NONCE_BYTES:], place.associated_data())
    except (InvalidTag, ValueError):  # ValueError: a truncated nonce
        raise Unreadable from None
    return plain.decode()
