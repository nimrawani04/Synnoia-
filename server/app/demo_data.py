"""Data-driven meeting loader: runs raw JSON transcripts through the real analyzer.

Zero hardcoded ideas, conflicts, edges, or summaries — everything is computed live
by `analyze_and_append_turn()` from the transcript rows in `sample_20_speakers.json`.
"""

from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

from .analyzer.rules import analyze_and_append_turn
from .models import MeetingState, SPEAKER_PALETTE, Speaker

DATA_FILE = Path(__file__).resolve().parents[1] / "data" / "sample_20_speakers.json"


def _initials(name: str) -> str:
    parts = [p for p in name.strip().split() if p]
    if not parts:
        return "?"
    return (parts[0][0] + (parts[-1][0] if len(parts) > 1 else "")).upper()


def load_raw_sample_turns() -> dict:
    return json.loads(DATA_FILE.read_text(encoding="utf-8"))


def build_demo_meeting() -> MeetingState:
    raw = load_raw_sample_turns()
    now = datetime.now(timezone.utc).isoformat()
    state = MeetingState(
        id=raw.get("id", "all-hands-20-speakers"),
        title=raw.get("title", "20-Speaker Strategy Meeting"),
        description=raw.get("description", ""),
        status="live",
        created_at=now,
        updated_at=now,
    )

    spk_by_name: dict[str, Speaker] = {}
    for row in raw.get("turns", []):
        name = row["speaker"].strip()
        role = row.get("role", "Participant").strip()
        text = row["text"].strip()
        duration_s = float(row.get("duration_s", 6.0))
        if name not in spk_by_name:
            idx = len(state.speakers)
            spk = Speaker(
                id=f"S{idx + 1}",
                name=name,
                role=role,
                color=SPEAKER_PALETTE[idx % len(SPEAKER_PALETTE)],
                initials=_initials(name),
            )
            spk_by_name[name] = spk
            state.speakers.append(spk)
        analyze_and_append_turn(
            state,
            spk_by_name[name],
            text,
            duration_s=duration_s,
            source="dataset",
        )
    return state
