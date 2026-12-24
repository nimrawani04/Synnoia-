"""Server-side Speech-to-Text: Sarvam Saaras v4 (cloud) + faster-whisper (local fallback).

Works for ALL browsers (Chrome, Edge, Firefox, Safari) and uploaded audio files
(.wav, .mp3, .m4a, .webm, .ogg).
"""

from __future__ import annotations

import logging
import tempfile
import threading
from pathlib import Path

import httpx
import numpy as np

from ..config import settings

log = logging.getLogger("synnio.asr")


class Transcriber:
    def __init__(self) -> None:
        self._whisper = None
        self._whisper_lock = threading.Lock()

    def _resolve_model_name(self) -> str:
        """Prefer configured model; when 'auto', pick any locally cached faster-whisper model first."""
        wanted = settings.whisper_model
        if wanted and wanted != "auto":
            return wanted
        hub = Path.home() / ".cache" / "huggingface" / "hub"
        for candidate in ("small", "base.en", "base", "tiny.en", "tiny"):
            folder = hub / f"models--Systran--faster-whisper-{candidate}"
            if folder.exists():
                return candidate
        return "tiny.en"

    def status(self) -> dict:
        has_whisper = False
        try:
            import faster_whisper  # noqa: F401
            has_whisper = True
        except ImportError:
            pass
        resolved = self._resolve_model_name()
        return {
            "sarvam_configured": bool(settings.sarvam_api_key),
            "whisper_installed": has_whisper,
            "whisper_model": resolved,
            "provider": "Sarvam Saaras v4" if settings.sarvam_api_key else (
                f"faster-whisper ({resolved})" if has_whisper else "browser_only"
            ),
        }

    def _get_whisper(self):
        if self._whisper is not None:
            return self._whisper
        with self._whisper_lock:
            if self._whisper is None:
                from faster_whisper import WhisperModel
                model_name = self._resolve_model_name()
                log.info("Loading local faster-whisper model: %s", model_name)
                try:
                    self._whisper = WhisperModel(model_name, device="cpu", compute_type="int8", local_files_only=True)
                except Exception:
                    self._whisper = WhisperModel(model_name, device="cpu", compute_type="int8")
        return self._whisper

    def transcribe_file(self, audio_path: Path, language: str = "en") -> tuple[str, str]:
        """Return (text, source_name). Prefers Sarvam Saaras v4 when configured, else faster-whisper."""
        if settings.sarvam_api_key:
            try:
                text = self._transcribe_sarvam(audio_path)
                if text:
                    return text, "sarvam_saaras_v4"
            except Exception as exc:
                log.warning("Sarvam ASR failed, falling back to local Whisper: %s", exc)

        try:
            text = self._transcribe_whisper_file(audio_path, language=language)
            return text, f"whisper_{settings.whisper_model}"
        except Exception as exc:
            log.warning("Local Whisper failed: %s", exc)
            return "", "asr_unavailable"

    def transcribe_pcm(self, samples: np.ndarray, sample_rate: int = 16000) -> tuple[str, str]:
        """Transcribe a float32 mono PCM array (used by live WebSocket & diarized segments)."""
        import wave

        pcm16 = np.clip(samples * 32767.0, -32768, 32767).astype(np.int16)
        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
            tmp_path = Path(tmp.name)
        try:
            with wave.open(str(tmp_path), "wb") as wf:
                wf.setnchannels(1)
                wf.setsampwidth(2)
                wf.setframerate(sample_rate)
                wf.writeframes(pcm16.tobytes())
            return self.transcribe_file(tmp_path)
        finally:
            try:
                tmp_path.unlink(missing_ok=True)
            except Exception:
                pass

    def _transcribe_whisper_file(self, audio_path: Path, language: str = "en") -> str:
        model = self._get_whisper()
        segments, _info = model.transcribe(
            str(audio_path),
            language=language if language != "auto" else None,
            vad_filter=False,
            beam_size=1,
        )
        return " ".join(seg.text.strip() for seg in segments if seg.text.strip()).strip()

    def _transcribe_sarvam(self, audio_path: Path) -> str:
        with open(audio_path, "rb") as f:
            resp = httpx.post(
                "https://api.sarvam.ai/speech-to-text",
                headers={"api-subscription-key": settings.sarvam_api_key},
                files={"file": (audio_path.name, f, "audio/wav")},
                data={"model": "saarika:v2", "language_code": "unknown"},
                timeout=15.0,
            )
        resp.raise_for_status()
        data = resp.json()
        return str(data.get("transcript", "")).strip()


transcriber = Transcriber()
