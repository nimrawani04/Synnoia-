"""SQLite storage for meetings, state snapshots, and event logs."""

from __future__ import annotations

import json
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path

from .config import settings
from .models import MeetingState, MeetingSummary


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class MeetingDB:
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
                CREATE TABLE IF NOT EXISTS meetings (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    description TEXT NOT NULL DEFAULT '',
                    status TEXT NOT NULL DEFAULT 'live',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    state_json TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS events (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    meeting_id TEXT NOT NULL,
                    event_type TEXT NOT NULL,
                    payload_json TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS idx_events_meeting ON events(meeting_id);
                """
            )
            self._conn.commit()

    def save_meeting(self, state: MeetingState) -> None:
        state.updated_at = _now_iso()
        payload = state.model_dump_json()
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO meetings (id, title, description, status, created_at, updated_at, state_json)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    title = excluded.title,
                    description = excluded.description,
                    status = excluded.status,
                    updated_at = excluded.updated_at,
                    state_json = excluded.state_json
                """,
                (
                    state.id,
                    state.title,
                    state.description,
                    state.status,
                    state.created_at,
                    state.updated_at,
                    payload,
                ),
            )
            self._conn.commit()

    def get_meeting(self, meeting_id: str) -> MeetingState | None:
        with self._lock:
            row = self._conn.execute(
                "SELECT state_json FROM meetings WHERE id = ?", (meeting_id,)
            ).fetchone()
        if not row:
            return None
        return MeetingState.model_validate_json(row["state_json"])

    def list_meetings(self) -> list[MeetingSummary]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT id, title, description, status, created_at, updated_at, state_json "
                "FROM meetings ORDER BY updated_at DESC"
            ).fetchall()
        summaries: list[MeetingSummary] = []
        for row in rows:
            try:
                data = json.loads(row["state_json"])
            except json.JSONDecodeError:
                continue
            summaries.append(
                MeetingSummary(
                    id=row["id"],
                    title=row["title"],
                    description=row["description"],
                    status=row["status"],
                    created_at=row["created_at"],
                    updated_at=row["updated_at"],
                    speaker_count=len(data.get("speakers", [])),
                    turn_count=len(data.get("utterances", [])),
                    conflict_count=len(data.get("conflicts", [])),
                    topic_count=len(data.get("topics", [])),
                    idea_count=len(data.get("ideas", [])),
                )
            )
        return summaries

    def delete_meeting(self, meeting_id: str) -> bool:
        with self._lock:
            cur = self._conn.execute("DELETE FROM meetings WHERE id = ?", (meeting_id,))
            self._conn.execute("DELETE FROM events WHERE meeting_id = ?", (meeting_id,))
            self._conn.commit()
            return cur.rowcount > 0

    def log_event(self, meeting_id: str, event_type: str, payload: dict) -> None:
        with self._lock:
            self._conn.execute(
                "INSERT INTO events (meeting_id, event_type, payload_json, created_at) VALUES (?, ?, ?, ?)",
                (meeting_id, event_type, json.dumps(payload), _now_iso()),
            )
            self._conn.commit()
