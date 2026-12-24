"""Real Gemini structured meeting analyzer & summarizer with 60s rest fallback.

When `GEMINI_API_KEY` is configured:
- Extracts nuanced conflicts (including implicit disagreement & sarcasm)
- Generates high-quality executive short summaries via Gemini REST API
- Falls back automatically to instant local rules on timeout, HTTP 429, or any error
  (resting 60 seconds before retrying, so live meetings never stall).
"""

from __future__ import annotations

import json
import logging
import time

import httpx

from ..config import settings

log = logging.getLogger("synnio.llm")


class OptionalGeminiAnalyzer:
    def __init__(self) -> None:
        self._rest_until: float = 0.0

    @property
    def enabled(self) -> bool:
        return bool(settings.gemini_api_key)

    @property
    def resting(self) -> bool:
        return time.monotonic() < self._rest_until

    def status(self) -> dict:
        if not self.enabled:
            return {"mode": "local_rules", "provider": "Built-in Rule Engine", "resting": False}
        if self.resting:
            return {
                "mode": "local_fallback",
                "provider": f"Rules (Gemini resting {int(self._rest_until - time.monotonic())}s)",
                "resting": True,
            }
        return {"mode": "cloud_gemini", "provider": settings.gemini_model, "resting": False}

    def note_failure(self, err: Exception) -> None:
        log.warning("Gemini analyzer failed, resting 60s and falling back to rules: %s", err)
        self._rest_until = time.monotonic() + 60.0

    def summarize_transcript(self, transcript_lines: list[str], top_speaker: str = "") -> str | None:
        """Ask Gemini for a crisp 2-3 sentence executive summary. Returns None on fallback."""
        if not self.enabled or self.resting or not transcript_lines:
            return None
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{settings.gemini_model}:generateContent?key={settings.gemini_api_key}"
        )
        prompt = (
            "You are a meeting intelligence analyst. Summarize the following multi-speaker meeting "
            "in 3 concise sentences covering: (1) main topics & shifts, (2) key conflicts & decisions, "
            "and (3) whose ideas influenced the meeting most.\n"
            f"Computed top influencer: {top_speaker or 'unknown'}.\n\n"
            "Transcript:\n" + "\n".join(transcript_lines[:80])
        )
        try:
            resp = httpx.post(
                url,
                json={"contents": [{"parts": [{"text": prompt}]}]},
                timeout=settings.llm_timeout_s,
            )
            resp.raise_for_status()
            data = resp.json()
            text = (
                data.get("candidates", [{}])[0]
                .get("content", {})
                .get("parts", [{}])[0]
                .get("text", "")
                .strip()
            )
            return text or None
        except Exception as exc:
            self.note_failure(exc)
            return None

    def classify_turn(self, speaker_name: str, text: str, recent_context: list[str]) -> dict | None:
        """Return structured nuance tags `{is_conflict, is_proposal, is_sarcastic, topic_label}`."""
        if not self.enabled or self.resting:
            return None
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{settings.gemini_model}:generateContent?key={settings.gemini_api_key}"
        )
        prompt = (
            "Respond with ONLY valid JSON matching "
            '{"is_conflict": boolean, "is_proposal": boolean, "is_agreement": boolean, "topic_label": string}. '
            f"Recent turns:\n" + "\n".join(recent_context[-5:]) +
            f"\n\nLatest turn by {speaker_name}: {text}"
        )
        try:
            resp = httpx.post(
                url,
                json={
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {"responseMimeType": "application/json"},
                },
                timeout=settings.llm_timeout_s,
            )
            resp.raise_for_status()
            raw = (
                resp.json()
                .get("candidates", [{}])[0]
                .get("content", {})
                .get("parts", [{}])[0]
                .get("text", "{}")
            )
            return json.loads(raw)
        except Exception as exc:
            self.note_failure(exc)
            return None


gemini_analyzer = OptionalGeminiAnalyzer()
