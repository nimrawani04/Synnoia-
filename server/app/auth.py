"""Authentication & multi-room session management (scrypt + HttpOnly cookies)."""

from __future__ import annotations

import hashlib
import hmac
import secrets
import sqlite3
import threading
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path

from .config import settings

SESSION_DAYS = 14


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1)
    return f"scrypt${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        scheme, salt_hex, hash_hex = stored.split("$", 2)
        if scheme != "scrypt":
            return False
        salt = bytes.fromhex(salt_hex)
        expected = bytes.fromhex(hash_hex)
        actual = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=2**14, r=8, p=1)
        return hmac.compare_digest(actual, expected)
    except Exception:
        return False


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


class AuthStore:
    """Stores users, hashed session tokens, rooms, and enrolled voiceprints in SQLite."""

    def __init__(self, db_path: Path | None = None) -> None:
        self.db_path = db_path or settings.db_path
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._conn = sqlite3.connect(str(self.db_path), check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._init_schema()

    def _init_schema(self) -> None:
        with self._lock:
            self._conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id TEXT PRIMARY KEY,
                    username TEXT UNIQUE NOT NULL,
                    display_name TEXT NOT NULL,
                    password_hash TEXT NOT NULL,
                    role TEXT NOT NULL DEFAULT 'member',
                    room_id TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS sessions (
                    token_hash TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    expires_at TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS voiceprints (
                    id TEXT PRIMARY KEY,
                    room_id TEXT NOT NULL,
                    speaker_name TEXT NOT NULL,
                    role TEXT NOT NULL DEFAULT 'Participant',
                    embedding_json TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
                """
            )
            self._conn.commit()

    def register_user(self, username: str, password: str, display_name: str = "") -> dict:
        clean = username.strip().lower()
        if len(clean) < 3:
            raise ValueError("Username must be at least 3 characters.")
        if len(password) < 6:
            raise ValueError("Password must be at least 6 characters.")
        uid = f"usr-{uuid.uuid4().hex[:8]}"
        room_id = f"room-{uuid.uuid4().hex[:8]}"
        name = display_name.strip() or username.strip()
        with self._lock:
            existing = self._conn.execute("SELECT id FROM users WHERE username = ?", (clean,)).fetchone()
            if existing:
                raise ValueError("Username is already registered.")
            count = self._conn.execute("SELECT COUNT(*) AS c FROM users").fetchone()["c"]
            role = "owner" if count == 0 else "member"
            self._conn.execute(
                "INSERT INTO users (id, username, display_name, password_hash, role, room_id, created_at) "
                "VALUES (?, ?, ?, ?, ?, ?, ?)",
                (uid, clean, name, hash_password(password), role, room_id, _now_iso()),
            )
            self._conn.commit()
        return {"id": uid, "username": clean, "display_name": name, "role": role, "room_id": room_id}

    def authenticate(self, username: str, password: str) -> dict | None:
        clean = username.strip().lower()
        with self._lock:
            row = self._conn.execute("SELECT * FROM users WHERE username = ?", (clean,)).fetchone()
        if not row or not verify_password(password, row["password_hash"]):
            return None
        return {
            "id": row["id"],
            "username": row["username"],
            "display_name": row["display_name"],
            "role": row["role"],
            "room_id": row["room_id"],
        }

    def create_session(self, user_id: str) -> str:
        raw_token = secrets.token_urlsafe(32)
        expires = (datetime.now(timezone.utc) + timedelta(days=SESSION_DAYS)).isoformat()
        with self._lock:
            self._conn.execute(
                "INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
                (_hash_token(raw_token), user_id, expires, _now_iso()),
            )
            self._conn.commit()
        return raw_token

    def get_user_by_token(self, raw_token: str | None) -> dict | None:
        if not raw_token:
            return None
        with self._lock:
            row = self._conn.execute(
                "SELECT u.id, u.username, u.display_name, u.role, u.room_id, s.expires_at "
                "FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?",
                (_hash_token(raw_token),),
            ).fetchone()
        if not row:
            return None
        if datetime.fromisoformat(row["expires_at"]) < datetime.now(timezone.utc):
            self.revoke_session(raw_token)
            return None
        return {
            "id": row["id"],
            "username": row["username"],
            "display_name": row["display_name"],
            "role": row["role"],
            "room_id": row["room_id"],
        }

    def revoke_session(self, raw_token: str | None) -> None:
        if not raw_token:
            return
        with self._lock:
            self._conn.execute("DELETE FROM sessions WHERE token_hash = ?", (_hash_token(raw_token),))
            self._conn.commit()

    def save_voiceprint(self, room_id: str, speaker_name: str, role: str, embedding: list[float]) -> dict:
        import json

        vp_id = f"vp-{uuid.uuid4().hex[:8]}"
        now = _now_iso()
        with self._lock:
            self._conn.execute(
                "INSERT INTO voiceprints (id, room_id, speaker_name, role, embedding_json, created_at) "
                "VALUES (?, ?, ?, ?, ?, ?)",
                (vp_id, room_id, speaker_name.strip(), role.strip() or "Participant", json.dumps(embedding), now),
            )
            self._conn.commit()
        return {"id": vp_id, "room_id": room_id, "speaker_name": speaker_name, "role": role, "created_at": now}

    def list_voiceprints(self, room_id: str = "default") -> list[dict]:
        import json

        with self._lock:
            rows = self._conn.execute(
                "SELECT id, room_id, speaker_name, role, embedding_json, created_at "
                "FROM voiceprints WHERE room_id = ? ORDER BY created_at DESC",
                (room_id,),
            ).fetchall()
        return [
            {
                "id": r["id"],
                "room_id": r["room_id"],
                "speaker_name": r["speaker_name"],
                "role": r["role"],
                "embedding": json.loads(r["embedding_json"]),
                "created_at": r["created_at"],
            }
            for r in rows
        ]
