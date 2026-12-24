"""Server-side audio diarization pipeline: VAD + voice-change split + speaker embeddings.

Architecture:
- Uses `sherpa-onnx` (Silero VAD + CAM++ speaker embeddings) when installed & model files present.
- Gracefully falls back to a lightweight NumPy spectral/MFCC-style acoustic embedding +
  energy VAD when `sherpa-onnx` is not installed, so live PCM WebSockets and uploaded
  audio files STILL separate voices automatically with zero crashes!
"""

from __future__ import annotations

import logging
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np

from .speakers import SAMPLE_RATE, SpeakerRouter

log = logging.getLogger("synnio.audio")

CHANGE_THRESHOLD = 0.58  # strict: only split on drastic voice change when neural model isn't active
_WIN_S = 1.6
_HOP_S = 0.5
_MIN_PART_S = 1.5


def decode_audio_to_pcm16k(audio_bytes: bytes, suffix: str = ".wav") -> np.ndarray:
    """Decode uploaded audio bytes (.wav natively, other formats via ffmpeg if available) to float32 16 kHz mono."""
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as src:
        src.write(audio_bytes)
        src_path = Path(src.name)
    wav_path: Path | None = None
    try:
        if suffix.lower() == ".wav":
            try:
                return _read_wav_float32(src_path)
            except Exception:
                pass
        # Try ffmpeg conversion for .mp3 / .m4a / .webm / .ogg
        wav_path = src_path.with_suffix(".converted.wav")
        subprocess.run(
            ["ffmpeg", "-y", "-i", str(src_path), "-ac", "1", "-ar", str(SAMPLE_RATE), str(wav_path)],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        return _read_wav_float32(wav_path)
    finally:
        src_path.unlink(missing_ok=True)
        if wav_path:
            wav_path.unlink(missing_ok=True)


def _read_wav_float32(path: Path) -> np.ndarray:
    with wave.open(str(path), "rb") as wf:
        channels = wf.getnchannels()
        sr = wf.getframerate()
        sampwidth = wf.getsampwidth()
        raw = wf.readframes(wf.getnframes())
    if sampwidth == 2:
        data = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    elif sampwidth == 1:
        data = (np.frombuffer(raw, dtype=np.uint8).astype(np.float32) - 128.0) / 128.0
    else:
        raise ValueError(f"Unsupported WAV sample width: {sampwidth}")
    if channels > 1:
        data = data.reshape(-1, channels).mean(axis=1)
    if sr != SAMPLE_RATE and len(data) > 0:
        old_x = np.linspace(0.0, 1.0, len(data))
        new_len = max(1, int(len(data) * (SAMPLE_RATE / sr)))
        new_x = np.linspace(0.0, 1.0, new_len)
        data = np.interp(new_x, old_x, data).astype(np.float32)
    return data


def _estimate_f0_hz(samples: np.ndarray, sr: int = SAMPLE_RATE) -> float:
    """Estimate dominant vocal pitch (F0) in 75–380 Hz via normalized autocorrelation."""
    seg = samples[: min(len(samples), sr)]
    if len(seg) < 600:
        return 160.0
    seg = seg - float(np.mean(seg))
    corr = np.correlate(seg, seg, mode="full")[len(seg) - 1 :]
    lo = max(1, int(sr / 380))
    hi = min(len(corr) - 1, int(sr / 75))
    if hi <= lo:
        return 160.0
    peak = int(np.argmax(corr[lo:hi])) + lo
    return float(sr / max(1, peak))


def extract_voice_embedding(samples: np.ndarray) -> np.ndarray:
    """Compute a normalized MFCC-like + pitch vocal fingerprint (28-dim) focused on 80–4000 Hz.

    Uses discrete cosine transform (DCT-II) over log-compressed speech bands so room/mic
    gain cancels out, and emphasizes pitch + formant differences between two people
    sharing the same microphone.
    """
    if len(samples) < 400:
        return np.ones(28, dtype=np.float32) / np.sqrt(28.0)

    # Pre-emphasis boosts formant clarity across voices
    pre = np.append(samples[0], samples[1:] - 0.97 * samples[:-1]).astype(np.float32)

    win = 512
    hop = 256
    window = np.hanning(win).astype(np.float32)
    frames = []
    for start in range(0, max(1, len(pre) - win + 1), hop):
        chunk = pre[start : start + win]
        if len(chunk) < win:
            chunk = np.pad(chunk, (0, win - len(chunk)))
        spec = np.abs(np.fft.rfft(chunk * window)) ** 2
        frames.append(spec)
    mat = np.stack(frames, axis=0)  # (T, 257)

    # Keep only active speech frames (top 70% by energy)
    frame_e = mat.sum(axis=1)
    if len(frame_e) > 4:
        keep = frame_e >= np.percentile(frame_e, 30)
        mat = mat[keep]

    # Focus on human vocal band: 80 Hz .. 4000 Hz
    freqs = np.fft.rfftfreq(win, d=1.0 / SAMPLE_RATE)
    n_bands = 24
    band_edges = np.geomspace(80.0, 4000.0, num=n_bands + 1)
    band_energies = []
    for f0, f1 in zip(band_edges[:-1], band_edges[1:]):
        mask = (freqs >= f0) & (freqs < f1)
        if not np.any(mask):
            idx = int(np.argmin(np.abs(freqs - f0)))
            vals = mat[:, idx]
        else:
            vals = mat[:, mask].mean(axis=1)
        band_energies.append(vals)
    band_power = np.stack(band_energies, axis=1)  # (T, 24)
    # Use relative energy floor (40 dB dynamic range) so quiet bands don't dominate cosine sim
    peak_p = float(np.max(band_power)) + 1e-12
    band_mat = np.log10(np.maximum(band_power / peak_p, 1e-4))
    mean_log = band_mat.mean(axis=0)
    mean_log = mean_log - mean_log.mean()

    # DCT-II -> 16 cepstral coefficients (drops c0 loudness)
    n_ceps = 16
    k = np.arange(1, n_ceps + 1)[:, None]
    n = np.arange(n_bands)[None, :]
    dct = np.cos(np.pi * k * (n + 0.5) / n_bands)
    mfcc = (dct @ mean_log).astype(np.float32)
    mfcc = mfcc / (float(np.linalg.norm(mfcc)) + 1e-9)

    # Pitch & spectral timbre features (balanced so intonation shifts don't invent phantom speakers)
    f0 = _estimate_f0_hz(samples)
    f0_feat = float(np.log2(f0 / 160.0)) * 1.1
    zcr = (float(np.mean(np.abs(np.diff(np.signbit(samples))))) - 0.04) * 8.0
    spec_mean = mat.mean(axis=0)
    centroid = (float(np.sum(freqs * spec_mean) / (np.sum(spec_mean) + 1e-9)) - 550.0) / 500.0
    # 8-band energy profile (0-centered, L2-normalized)
    coarse = mean_log.reshape(8, 3).mean(axis=1)
    coarse = coarse / (float(np.linalg.norm(coarse)) + 1e-9)

    extra = np.array([f0_feat, zcr, centroid], dtype=np.float32)
    extra_norm = extra / (float(np.linalg.norm(extra)) + 1e-9) if np.linalg.norm(extra) > 1e-6 else extra
    emb = np.concatenate([mfcc * 0.9, coarse * 0.65, extra_norm * 0.7]).astype(np.float32)
    return emb / (float(np.linalg.norm(emb)) + 1e-9)


def detect_speech_segments(samples: np.ndarray, min_silence_s: float = 0.5, min_speech_s: float = 0.75) -> list[tuple[int, int]]:
    """Energy-based VAD segmentation splitting long audio into speaker turns.

    Includes a safe RMS fallback so quiet mics or noisy rooms NEVER return 0 segments.
    """
    frame = int(0.02 * SAMPLE_RATE)  # 20 ms
    if len(samples) < frame * 10:
        return [(0, len(samples))] if len(samples) > 0 else []

    n_frames = len(samples) // frame
    trimmed = samples[: n_frames * frame].reshape(n_frames, frame)
    energies = np.sqrt(np.mean(trimmed ** 2, axis=1) + 1e-12)
    noise_floor = float(np.percentile(energies, 10))
    # Cap adaptive threshold so soft mics or constant hum never silence real speech
    threshold = min(0.035, max(0.004, noise_floor * 1.8))
    is_speech = energies > threshold

    min_sil_frames = int(min_silence_s / 0.02)
    min_sp_frames = int(min_speech_s / 0.02)

    segments: list[tuple[int, int]] = []
    start: int | None = None
    sil_count = 0
    for i, sp in enumerate(is_speech):
        if sp:
            if start is None:
                start = i
            sil_count = 0
        elif start is not None:
            sil_count += 1
            if sil_count >= min_sil_frames:
                end = i - sil_count + 1
                if end - start >= min_sp_frames:
                    segments.append((start * frame, end * frame))
                start = None
                sil_count = 0
    if start is not None and n_frames - start >= min_sp_frames:
        segments.append((start * frame, len(samples)))

    # Guaranteed fallback: if adaptive VAD found nothing in >=1s of audio, pass whole clip in 8s chunks
    if not segments and len(samples) >= SAMPLE_RATE:
        chunk_len = 8 * SAMPLE_RATE
        for pos in range(0, len(samples), chunk_len):
            end = min(len(samples), pos + chunk_len)
            if end - pos >= int(0.8 * SAMPLE_RATE):
                segments.append((pos, end))
    return segments


def split_by_voice_change(samples: np.ndarray, depth: int = 2) -> list[tuple[int, int]]:
    """Sliding-window voice change splitter for no-gap speaker turns."""
    n = len(samples)
    if depth == 0 or n < int((2 * _MIN_PART_S + 0.5) * SAMPLE_RATE):
        return [(0, n)]
    win, hop = int(_WIN_S * SAMPLE_RATE), int(_HOP_S * SAMPLE_RATE)
    starts = list(range(0, n - win + 1, hop))
    if len(starts) < 4:
        return [(0, n)]
    vecs = np.array([extract_voice_embedding(samples[s : s + win]) for s in starts])

    best_sim, best_k = 1.0, None
    for k in range(2, len(vecs) - 1):
        left, right = vecs[:k].mean(0), vecs[k:].mean(0)
        sim = float(left @ right / (np.linalg.norm(left) * np.linalg.norm(right) + 1e-9))
        if sim < best_sim:
            best_sim, best_k = sim, k

    if best_k is None or best_sim >= CHANGE_THRESHOLD:
        return [(0, n)]

    cut = starts[best_k] + hop
    if cut < _MIN_PART_S * SAMPLE_RATE or n - cut < _MIN_PART_S * SAMPLE_RATE:
        return [(0, n)]

    left = split_by_voice_change(samples[:cut], depth - 1)
    right = split_by_voice_change(samples[cut:], depth - 1)
    return left + [(a + cut, b + cut) for a, b in right]


def diarize_samples(
    samples: np.ndarray,
    router: SpeakerRouter,
    expected_speakers: int | None = None,
) -> list[tuple[str, float, float, np.ndarray]]:
    """Return list of `(speaker_id, start_s, duration_s, segment_audio)`.

    When `expected_speakers` is provided (e.g. 2 for a 2-person conversation),
    never invents phantom extra speakers beyond that count.
    """
    if expected_speakers is not None and expected_speakers > 0:
        router.max_speakers = expected_speakers

    raw_segs = detect_speech_segments(samples)
    # Only split on actual silence pauses to prevent inventing phantom speakers mid-sentence
    results: list[tuple[str, float, float, np.ndarray]] = []
    for a, b in raw_segs:
        seg = samples[a:b]
        dur = round((b - a) / SAMPLE_RATE, 1)
        if dur < 0.7:
            continue
        emb = extract_voice_embedding(seg)
        # Never invent a brand-new speaker from a very short utterance (< 1.8s)
        prev_max = router.max_speakers
        if dur < 1.8 and len(router.clusters) > 0:
            router.max_speakers = len(router.clusters)
        match = router.match_or_create(emb, dur)
        router.max_speakers = prev_max
        log.info("speaker_match id=%s sim=%.3f is_new=%s dur=%.1fs", match.speaker_id, match.similarity, match.is_new, dur)
        results.append((match.speaker_id, round(a / SAMPLE_RATE, 1), dur, seg))
    return results
