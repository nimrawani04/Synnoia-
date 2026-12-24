"""Central MeetingEngine managing state, WebSocket broadcast, live demo replay & persistence."""

from __future__ import annotations

import asyncio
import csv
import io
import uuid
from datetime import datetime, timezone

from fastapi import WebSocket

from .analyzer.llm import gemini_analyzer
from .analyzer.rules import analyze_and_append_turn, recompute_analytics
from .asr.transcriber import transcriber
from .auth import AuthStore
from .db import MeetingDB
from .demo_data import build_demo_meeting, load_raw_sample_turns
from .models import (
    AddTurnRequest,
    MeetingState,
    MeetingSummary,
    ResolveConflictRequest,
    SPEAKER_PALETTE,
    Speaker,
    UpdateIdeaRequest,
)
from .pipeline.audio_pipeline import decode_audio_to_pcm16k, diarize_samples
from .pipeline.speakers import SpeakerRouter


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def speaker_color_for_index(idx: int) -> str:
    """Return a curated hex color for the first 20 speakers, then golden-angle HSL colors forever."""
    if idx < len(SPEAKER_PALETTE):
        return SPEAKER_PALETTE[idx]
    import colorsys

    hue = ((idx * 137.508) % 360.0) / 360.0
    sat = 0.72 if idx % 2 == 0 else 0.62
    val = 0.88 if idx % 3 != 0 else 0.76
    r, g, b = colorsys.hsv_to_rgb(hue, sat, val)
    return f"#{int(r * 255):02X}{int(g * 255):02X}{int(b * 255):02X}"


def _initials(name: str) -> str:
    parts = [p for p in name.strip().split() if p]
    if not parts:
        return "?"
    return (parts[0][0] + (parts[-1][0] if len(parts) > 1 else "")).upper()


class MeetingEngine:
    def __init__(self, db: MeetingDB | None = None) -> None:
        self.db = db or MeetingDB()
        self.auth = AuthStore(self.db.db_path)
        self.router = SpeakerRouter()
        self.sockets: set[WebSocket] = set()
        self._lock = asyncio.Lock()
        self._playback_task: asyncio.Task | None = None
        self.active_state: MeetingState = self._load_initial_meeting()

    def _load_initial_meeting(self) -> MeetingState:
        existing = self.db.get_meeting("all-hands-20-speakers")
        if existing:
            return existing
        demo = build_demo_meeting()
        self.db.save_meeting(demo)
        return demo

    def get_system_status(self) -> dict:
        has_sherpa = False
        has_whisper = False
        try:
            import sherpa_onnx  # noqa: F401
            has_sherpa = True
        except ImportError:
            pass
        try:
            import faster_whisper  # noqa: F401
            has_whisper = True
        except ImportError:
            pass
        return {
            "llm": gemini_analyzer.status(),
            "active_meeting_id": self.active_state.id,
            "connected_clients": len(self.sockets),
            "playback_running": bool(self._playback_task and not self._playback_task.done()),
            "audio_pipeline": {
                "browser_live_asr": True,
                "browser_voice_clustering": True,
                "server_sherpa_onnx": has_sherpa,
                "server_whisper": has_whisper,
                "asr": transcriber.status(),
            },
        }

    # ------------------------------------------------------------ WebSockets

    async def connect(self, ws: WebSocket) -> None:
        await ws.accept()
        self.sockets.add(ws)
        await ws.send_json(
            {
                "type": "meeting.snapshot",
                "payload": self.active_state.model_dump(),
                "system": self.get_system_status(),
            }
        )

    def disconnect(self, ws: WebSocket) -> None:
        self.sockets.discard(ws)

    async def broadcast(self, event_type: str, payload: dict) -> None:
        if not self.sockets:
            return
        msg = {"type": event_type, "payload": payload}
        dead: list[WebSocket] = []
        for ws in list(self.sockets):
            try:
                await ws.send_json(msg)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.sockets.discard(ws)

    # ------------------------------------------------------------ Meetings

    def list_meetings(self) -> list[MeetingSummary]:
        return self.db.list_meetings()

    async def create_meeting(self, title: str, description: str = "") -> MeetingState:
        self.stop_playback()
        now = _now_iso()
        state = MeetingState(
            id=f"mtg-{uuid.uuid4().hex[:8]}",
            title=title.strip() or "Untitled Meeting",
            description=description.strip(),
            status="live",
            created_at=now,
            updated_at=now,
        )
        async with self._lock:
            self.active_state = state
            self.db.save_meeting(state)
        await self.broadcast("meeting.snapshot", state.model_dump())
        return state

    async def load_meeting(self, meeting_id: str) -> MeetingState | None:
        self.stop_playback()
        state = self.db.get_meeting(meeting_id)
        if not state:
            return None
        async with self._lock:
            self.active_state = state
        await self.broadcast("meeting.snapshot", state.model_dump())
        return state

    async def reset_demo_meeting(self) -> MeetingState:
        self.stop_playback()
        demo = build_demo_meeting()
        async with self._lock:
            self.active_state = demo
            self.db.save_meeting(demo)
        await self.broadcast("meeting.snapshot", demo.model_dump())
        return demo

    def delete_meeting(self, meeting_id: str) -> bool:
        if meeting_id == self.active_state.id:
            return False
        return self.db.delete_meeting(meeting_id)

    # ------------------------------------------------------------ Turns & Actions

    def _get_or_create_speaker(self, name: str, role: str = "Participant") -> tuple[Speaker, bool]:
        clean = name.strip() or f"Speaker {len(self.active_state.speakers) + 1}"
        for s in self.active_state.speakers:
            if s.name.lower() == clean.lower():
                return s, False
        idx = len(self.active_state.speakers)
        spk = Speaker(
            id=f"S{idx + 1}",
            name=clean,
            role=role.strip() or "Participant",
            color=speaker_color_for_index(idx),
            initials=_initials(clean),
        )
        self.active_state.speakers.append(spk)
        return spk, True

    async def add_turn(self, req: AddTurnRequest) -> MeetingState:
        async with self._lock:
            speaker, is_new = self._get_or_create_speaker(req.speaker_name, req.speaker_role)
            if is_new:
                await self.broadcast("speaker.joined", speaker.model_dump())
            result = analyze_and_append_turn(
                self.active_state,
                speaker,
                req.text,
                duration_s=req.duration_s,
                topic_hint=req.topic_hint,
                source=req.source,
            )
            self.db.save_meeting(self.active_state)
            self.db.log_event(self.active_state.id, "utterance.added", result["utterance"].model_dump())

        for ev_type, payload in result["events"]:
            await self.broadcast(ev_type, payload)
        await self.broadcast("meeting.snapshot", self.active_state.model_dump())
        return self.active_state

    async def resolve_conflict(self, conflict_id: str, req: ResolveConflictRequest) -> MeetingState | None:
        async with self._lock:
            conflict = next((c for c in self.active_state.conflicts if c.id == conflict_id), None)
            if not conflict:
                return None
            conflict.status = req.status
            if req.resolution_note:
                conflict.resolution_note = req.resolution_note
            if req.resolved_by_speaker_id:
                conflict.resolved_by_speaker_id = req.resolved_by_speaker_id
            recompute_analytics(self.active_state)
            self.db.save_meeting(self.active_state)
        await self.broadcast("meeting.snapshot", self.active_state.model_dump())
        return self.active_state

    async def update_idea(self, idea_id: str, req: UpdateIdeaRequest) -> MeetingState | None:
        async with self._lock:
            idea = next((i for i in self.active_state.ideas if i.id == idea_id), None)
            if not idea:
                return None
            idea.status = req.status
            if req.outcome_note:
                idea.outcome_note = req.outcome_note
            recompute_analytics(self.active_state)
            self.db.save_meeting(self.active_state)
        await self.broadcast("meeting.snapshot", self.active_state.model_dump())
        return self.active_state

    async def rename_speaker(self, speaker_id: str, name: str, role: str | None = None) -> MeetingState | None:
        clean_name = name.strip()
        if not clean_name:
            return None
        async with self._lock:
            spk = next((s for s in self.active_state.speakers if s.id == speaker_id), None)
            if not spk:
                return None
            spk.name = clean_name
            spk.initials = _initials(clean_name)
            if role is not None and role.strip():
                spk.role = role.strip()
            recompute_analytics(self.active_state)
            self.db.save_meeting(self.active_state)
        await self.broadcast("meeting.snapshot", self.active_state.model_dump())
        return self.active_state

    async def merge_speakers(self, source_id: str, target_id: str) -> MeetingState | None:
        """Merge `source_id` into `target_id`, rewriting turns, ideas, conflicts & edges."""
        if source_id == target_id:
            return self.active_state
        async with self._lock:
            src = next((s for s in self.active_state.speakers if s.id == source_id), None)
            dst = next((s for s in self.active_state.speakers if s.id == target_id), None)
            if not src or not dst:
                return None

            for u in self.active_state.utterances:
                if u.speaker_id == source_id:
                    u.speaker_id = target_id
                if u.influenced_by_speaker_id == source_id:
                    u.influenced_by_speaker_id = target_id

            for idea in self.active_state.ideas:
                if idea.originator_id == source_id:
                    idea.originator_id = target_id
                idea.supporter_ids = list(dict.fromkeys(target_id if x == source_id else x for x in idea.supporter_ids))
                idea.opponent_ids = list(dict.fromkeys(target_id if x == source_id else x for x in idea.opponent_ids))
                idea.refined_by_ids = list(dict.fromkeys(target_id if x == source_id else x for x in idea.refined_by_ids))

            for c in self.active_state.conflicts:
                if c.speaker_a_id == source_id:
                    c.speaker_a_id = target_id
                if c.speaker_b_id == source_id:
                    c.speaker_b_id = target_id
                if c.resolved_by_speaker_id == source_id:
                    c.resolved_by_speaker_id = target_id

            for t in self.active_state.topics:
                if t.initiated_by_speaker_id == source_id:
                    t.initiated_by_speaker_id = target_id
                t.speaker_ids = list(dict.fromkeys(target_id if x == source_id else x for x in t.speaker_ids))

            new_edges = []
            for e in self.active_state.influence_edges:
                s_id = target_id if e.source_speaker_id == source_id else e.source_speaker_id
                d_id = target_id if e.target_speaker_id == source_id else e.target_speaker_id
                if s_id == d_id:
                    continue
                e.source_speaker_id = s_id
                e.target_speaker_id = d_id
                new_edges.append(e)
            self.active_state.influence_edges = new_edges

            self.active_state.speakers = [s for s in self.active_state.speakers if s.id != source_id]
            recompute_analytics(self.active_state)
            self.db.save_meeting(self.active_state)

        await self.broadcast("meeting.snapshot", self.active_state.model_dump())
        return self.active_state

    async def process_audio_upload(
        self,
        title: str,
        audio_bytes: bytes,
        suffix: str = ".wav",
        append: bool = False,
        expected_speakers: int | None = None,
        fallback_transcript: str = "",
    ) -> dict:
        """Diarize and transcribe an uploaded audio file via VAD + voice clustering + Whisper/Sarvam."""
        import uuid as _uuid

        samples = decode_audio_to_pcm16k(audio_bytes, suffix=suffix)
        router = self.router if append else SpeakerRouter()
        segments = diarize_samples(samples, router, expected_speakers=expected_speakers)

        pending_turns: list[tuple[str, str, float, str]] = []
        for spk_id, _start_s, dur_s, seg_audio in segments:
            text, src = transcriber.transcribe_pcm(seg_audio)
            if not text:
                continue
            pending_turns.append((spk_id, text, dur_s, src))

        # Full-audio fallback: if individual slices came back empty, run Whisper once on the whole recording
        if not pending_turns and len(samples) >= 8000:
            full_text, full_src = transcriber.transcribe_pcm(samples)
            if full_text:
                pending_turns.append(("S1", full_text, round(len(samples) / 16000.0, 1), full_src))

        # Final safety fallback: use live browser SpeechRecognition words if server ASR returned empty
        if not pending_turns and fallback_transcript.strip():
            # Split fallback transcript cleanly into sentences and distribute across detected speakers
            import re as _re

            parts = [p.strip() for p in _re.split(r"(?<=[.?!])\s+", fallback_transcript.strip()) if p.strip()]
            if not parts:
                parts = [fallback_transcript.strip()]
            spk_ids = [s[0] for s in segments] if segments else ["S1"]
            for i, part in enumerate(parts):
                pending_turns.append((spk_ids[i % len(spk_ids)], part, max(2.0, round(len(part.split()) * 0.45, 1)), "browser_live_asr"))

        if not pending_turns:
            raise ValueError(
                f"No words could be transcribed (ASR provider: {transcriber.status()['provider']}). "
                "Please verify your microphone is active and speak clearly."
            )

        transcribed_count = 0
        # Only swap active_state AFTER we actually have real transcribed turns!
        async with self._lock:
            if not append:
                now = _now_iso()
                state = MeetingState(
                    id=f"aud-{_uuid.uuid4().hex[:8]}",
                    title=title.strip() or "Recorded Meeting",
                    description=f"Real microphone audio diarized ({len(segments)} segments) & transcribed via {transcriber.status()['provider']}.",
                    status="completed",
                    created_at=now,
                    updated_at=now,
                )
                self.active_state = state
            else:
                state = self.active_state

            for spk_id, text, dur_s, src in pending_turns:
                transcribed_count += 1
                spk, _ = self._get_or_create_speaker(spk_id.replace("S", "Speaker "), "Participant")
                analyze_and_append_turn(state, spk, text, duration_s=dur_s, source=src)

            # Auto-name new recordings from what was actually discussed + date & time
            if not append and state.analytics.summary.suggested_title:
                stamp = datetime.now().strftime("%b %d, %Y · %I:%M %p")
                state.title = f"{state.analytics.summary.suggested_title} · {stamp}"
            self.db.save_meeting(state)

        await self.broadcast("meeting.snapshot", state.model_dump())
        return {
            "meeting": state.model_dump(),
            "segments_detected": len(segments),
            "turns_transcribed": transcribed_count,
            "asr_provider": transcriber.status()["provider"],
        }

    async def refresh_ai_summary(self) -> MeetingState:
        spk_map = {s.id: s for s in self.active_state.speakers}
        lines = [
            f"{spk_map[u.speaker_id].name if u.speaker_id in spk_map else u.speaker_id}: {u.text}"
            for u in self.active_state.utterances
        ]
        top_id = self.active_state.analytics.most_influential_speaker_id
        top_name = spk_map[top_id].name if top_id and top_id in spk_map else ""
        llm_summary = gemini_analyzer.summarize_transcript(lines, top_speaker=top_name)
        async with self._lock:
            recompute_analytics(self.active_state)
            if llm_summary:
                self.active_state.analytics.summary.short_summary = llm_summary
            self.db.save_meeting(self.active_state)
        await self.broadcast("meeting.snapshot", self.active_state.model_dump())
        return self.active_state

    # ------------------------------------------------------------ Live 10-Speaker Playback

    def stop_playback(self) -> None:
        if self._playback_task and not self._playback_task.done():
            self._playback_task.cancel()
        self._playback_task = None

    async def start_demo_playback(self, interval_s: float = 1.2) -> MeetingState:
        self.stop_playback()
        raw = load_raw_sample_turns()
        now = _now_iso()
        live_demo = MeetingState(
            id=f"live-20-{uuid.uuid4().hex[:6]}",
            title=f"Live Stream: {raw.get('title', '20-Speaker Meeting')}",
            description="Real-time data-driven playback streaming all 20 participants through the live analyzer.",
            status="live",
            created_at=now,
            updated_at=now,
        )
        async with self._lock:
            self.active_state = live_demo
            self.db.save_meeting(live_demo)
        await self.broadcast("meeting.snapshot", live_demo.model_dump())

        turns = raw.get("turns", [])

        async def _runner() -> None:
            try:
                for row in turns:
                    name = row["speaker"].strip()
                    role = row.get("role", "Participant").strip()
                    text = row["text"].strip()
                    dur = float(row.get("duration_s", 6.0))
                    await self.broadcast(
                        "transcript.partial",
                        {"speaker_name": name, "text": text[:70] + ("…" if len(text) > 70 else "")},
                    )
                    await asyncio.sleep(max(0.2, interval_s * 0.35))
                    await self.add_turn(
                        AddTurnRequest(
                            speaker_name=name,
                            speaker_role=role,
                            text=text,
                            duration_s=dur,
                            source="live_stream",
                        )
                    )
                    await asyncio.sleep(max(0.25, interval_s * 0.65))
                async with self._lock:
                    self.active_state.status = "completed"
                    self.db.save_meeting(self.active_state)
                await self.broadcast("meeting.snapshot", self.active_state.model_dump())
            except asyncio.CancelledError:
                return

        self._playback_task = asyncio.create_task(_runner())
        return live_demo

    async def import_transcript(self, title: str, content: str, fmt: str = "txt") -> MeetingState:
        """Parse uploaded TXT ('Speaker: text'), CSV, or JSON transcript and analyze dynamically."""
        import json as _json

        self.stop_playback()
        now = _now_iso()
        state = MeetingState(
            id=f"imp-{uuid.uuid4().hex[:8]}",
            title=title.strip() or "Imported Meeting Transcript",
            description=f"Dynamically analyzed from uploaded {fmt.upper()} transcript.",
            status="completed",
            created_at=now,
            updated_at=now,
        )

        rows: list[tuple[str, str, str, float | None]] = []
        if fmt == "json":
            data = _json.loads(content)
            items = data.get("turns", data) if isinstance(data, dict) else data
            for item in items:
                if not isinstance(item, dict):
                    continue
                spk = str(item.get("speaker") or item.get("speaker_name") or "Speaker 1").strip()
                role = str(item.get("role") or "Participant").strip()
                text = str(item.get("text") or item.get("transcript") or "").strip()
                dur = float(item["duration_s"]) if "duration_s" in item and item["duration_s"] else None
                if text:
                    rows.append((spk, role, text, dur))
        elif fmt == "csv":
            reader = csv.DictReader(io.StringIO(content))
            for item in reader:
                norm = {k.strip().lower(): (v or "").strip() for k, v in item.items() if k}
                spk = norm.get("speaker") or norm.get("name") or "Speaker 1"
                role = norm.get("role") or "Participant"
                text = norm.get("transcript") or norm.get("text") or norm.get("message") or ""
                if text:
                    rows.append((spk, role, text, None))
        else:
            for raw_line in content.splitlines():
                line = raw_line.strip()
                if not line:
                    continue
                if ":" in line:
                    left, right = line.split(":", 1)
                    if len(left.strip()) <= 40 and right.strip():
                        rows.append((left.strip(), "Participant", right.strip(), None))
                        continue
                rows.append(("Speaker 1", "Participant", line, None))

        async with self._lock:
            self.active_state = state
            for spk_name, role, text, dur in rows:
                spk, _ = self._get_or_create_speaker(spk_name, role)
                analyze_and_append_turn(
                    self.active_state,
                    spk,
                    text,
                    duration_s=dur,
                    source="imported",
                )
            self.db.save_meeting(self.active_state)

        await self.broadcast("meeting.snapshot", self.active_state.model_dump())
        return self.active_state

    # ------------------------------------------------------------ Export

    def export_word_html(self) -> str:
        """Generate a clean HTML document downloadable as .doc (opens in Word, Google Docs, LibreOffice)."""
        import html as _html

        st = self.active_state
        spk_map = {s.id: s for s in st.speakers}
        topic_map = {t.id: t for t in st.topics}
        esc = _html.escape

        summary_html = esc(st.analytics.summary.short_summary or "No summary generated.")
        conclusion_html = esc(st.analytics.summary.conclusion or "")

        speakers_rows = "".join(
            f"<tr>"
            f"<td><span style='display:inline-block;width:10px;height:10px;background:{esc(s.color)};border-radius:50%;margin-right:6px;'></span><strong>{esc(s.name)}</strong></td>"
            f"<td>{esc(s.role)}</td>"
            f"<td>{s.turn_count}</td>"
            f"<td>{s.speaking_seconds:.1f}s</td>"
            f"<td>{s.influence_score:.0f}/100</td>"
            f"</tr>"
            for s in sorted(st.speakers, key=lambda x: -x.influence_score)
        )

        decisions_li = "".join(f"<li>{esc(d)}</li>" for d in st.analytics.summary.key_decisions) or "<li>None recorded</li>"
        relations_li = "".join(f"<li>{esc(r)}</li>" for r in st.analytics.summary.speaker_relations) or "<li>None recorded</li>"
        refs_li = "".join(
            f"<li><strong>{esc(ref['speaker'])}</strong> (Turn #{ref['seq']}, {esc(ref['label'])}): <em>&ldquo;{esc(ref['quote'])}&rdquo;</em></li>"
            for ref in st.analytics.summary.references
        ) or "<li>None recorded</li>"

        conflicts_rows = "".join(
            f"<tr><td><strong>{esc(c.title)}</strong></td><td>{esc(c.status.title())}</td><td>{esc(c.summary)}</td><td>{esc(c.resolution_note)}</td></tr>"
            for c in st.conflicts
        ) or "<tr><td colspan='4'>No conflicts recorded.</td></tr>"

        transcript_rows = "".join(
            f"<tr>"
            f"<td>#{u.seq}</td>"
            f"<td style='color:{esc(spk_map[u.speaker_id].color if u.speaker_id in spk_map else '#333')};font-weight:bold;'>{esc(spk_map[u.speaker_id].name if u.speaker_id in spk_map else u.speaker_id)}</td>"
            f"<td>{esc(topic_map[u.topic_id].label if u.topic_id in topic_map else u.topic_id)}</td>"
            f"<td>{esc(u.text)}</td>"
            f"</tr>"
            for u in st.utterances
        )

        return f"""<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>{esc(st.title)}</title>
<style>
  body {{ font-family: Calibri, Arial, sans-serif; color: #1f2937; line-height: 1.45; margin: 28px; }}
  h1 {{ color: #111827; border-bottom: 2px solid #c8913f; padding-bottom: 6px; }}
  h2 {{ color: #7c5820; margin-top: 22px; }}
  table {{ width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 13px; }}
  th, td {{ border: 1px solid #d1d5db; padding: 7px 9px; text-align: left; vertical-align: top; }}
  th {{ background: #f3ede2; color: #111827; }}
  .box {{ background: #faf7f2; border-left: 4px solid #c8913f; padding: 10px 14px; margin: 10px 0; }}
</style>
</head>
<body>
  <h1>{esc(st.title)}</h1>
  <p><strong>Generated by Synnoia</strong> &middot; Speakers: {len(st.speakers)} &middot; Turns: {len(st.utterances)} &middot; Topics: {len(st.topics)} &middot; Conflicts: {len(st.conflicts)}</p>

  <div class="box">
    <strong>Short Summary:</strong> {summary_html}
    {"<br/><br/><strong>Conclusion:</strong> " + conclusion_html if conclusion_html else ""}
  </div>

  <h2>Key Decisions</h2>
  <ul>{decisions_li}</ul>

  <h2>Speakers &amp; Influence Ranking</h2>
  <table>
    <tr><th>Speaker</th><th>Role</th><th>Turns</th><th>Speaking Time</th><th>Influence</th></tr>
    {speakers_rows}
  </table>

  <h2>Speaker Relations</h2>
  <ul>{relations_li}</ul>

  <h2>Key Quote References</h2>
  <ul>{refs_li}</ul>

  <h2>Conflicts &amp; Resolutions</h2>
  <table>
    <tr><th>Conflict</th><th>Status</th><th>Summary</th><th>Outcome</th></tr>
    {conflicts_rows}
  </table>

  <h2>Full Chronological Transcript</h2>
  <table>
    <tr><th>#</th><th>Speaker</th><th>Topic</th><th>Transcript</th></tr>
    {transcript_rows}
  </table>
</body>
</html>"""

    def export_csv(self) -> str:
        buf = io.StringIO()
        writer = csv.writer(buf)
        spk_map = {s.id: s for s in self.active_state.speakers}
        topic_map = {t.id: t for t in self.active_state.topics}
        writer.writerow(
            [
                "Sequence",
                "Timestamp (s)",
                "Duration (s)",
                "Speaker",
                "Role",
                "Topic",
                "Sentiment",
                "Tags",
                "Conflicts",
                "Influenced By",
                "Transcript",
            ]
        )
        for u in self.active_state.utterances:
            spk = spk_map.get(u.speaker_id)
            topic = topic_map.get(u.topic_id)
            inf = spk_map.get(u.influenced_by_speaker_id) if u.influenced_by_speaker_id else None
            writer.writerow(
                [
                    u.seq,
                    u.timestamp_s,
                    u.duration_s,
                    spk.name if spk else u.speaker_id,
                    spk.role if spk else "",
                    topic.label if topic else u.topic_id,
                    u.sentiment,
                    "; ".join(u.tags),
                    "; ".join(u.conflict_ids),
                    inf.name if inf else "",
                    u.text,
                ]
            )
        return buf.getvalue()
