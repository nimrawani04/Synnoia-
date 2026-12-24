"""Speaker clustering & voice-change split pipeline.

When `sherpa-onnx` and voice models are installed, live audio uses CAM++
embeddings to distinguish speakers online. When running without voice models,
the meeting engine seamlessly supports manual, simulated, and transcript turns.
"""

from __future__ import annotations

import itertools
from dataclasses import dataclass, field

import numpy as np

from ..config import settings

SAMPLE_RATE = 16000
CHANGE_THRESHOLD = 0.45
SHORT_TURN_S = 0.9


@dataclass
class VoiceCluster:
    speaker_id: str
    centroid: np.ndarray
    seconds: float
    turns: int = 1


@dataclass
class SpeakerMatch:
    speaker_id: str
    similarity: float
    is_new: bool = False


@dataclass
class SpeakerRouter:
    """Online cosine-similarity speaker router for up to N meeting participants."""

    threshold: float = settings.speaker_threshold
    max_speakers: int = settings.max_speakers
    clusters: list[VoiceCluster] = field(default_factory=list)
    _counter: itertools.count = field(default_factory=lambda: itertools.count(1))

    def reset(self) -> None:
        self.clusters.clear()
        self._counter = itertools.count(1)

    def match_or_create(self, embedding: np.ndarray, duration_s: float) -> SpeakerMatch:
        norm = float(np.linalg.norm(embedding)) + 1e-9
        vec = (embedding / norm).astype(np.float32)

        best: VoiceCluster | None = None
        best_sim = -1.0
        for cluster in self.clusters:
            sim = float(cluster.centroid @ vec)
            if sim > best_sim:
                best_sim = sim
                best = cluster

        # Short turns ("yeah", "agreed") attach to the closest known voice
        if best is not None and (best_sim >= self.threshold or duration_s < SHORT_TURN_S):
            weight = max(0.2, min(duration_s, 5.0))
            total = best.seconds + weight
            updated = (best.centroid * best.seconds + vec * weight) / (total + 1e-9)
            best.centroid = updated / (np.linalg.norm(updated) + 1e-9)
            best.seconds = total
            best.turns += 1
            return SpeakerMatch(speaker_id=best.speaker_id, similarity=best_sim, is_new=False)

        if self.max_speakers > 0 and len(self.clusters) >= self.max_speakers and best is not None:
            return SpeakerMatch(speaker_id=best.speaker_id, similarity=best_sim, is_new=False)

        speaker_id = f"S{next(self._counter)}"
        self.clusters.append(VoiceCluster(speaker_id=speaker_id, centroid=vec, seconds=duration_s))
        return SpeakerMatch(speaker_id=speaker_id, similarity=best_sim, is_new=True)


def split_audio_by_energy_hint(samples: np.ndarray, min_part_s: float = 1.0) -> list[tuple[int, int]]:
    """Lightweight fallback splitter that splits long turns at deep pauses."""
    n = len(samples)
    if n < int(min_part_s * 3 * SAMPLE_RATE):
        return [(0, n)]
    frame = SAMPLE_RATE // 50  # 20 ms
    energies = np.array(
        [float(np.mean(samples[i : i + frame] ** 2)) for i in range(0, n - frame, frame)]
    )
    if len(energies) < 20:
        return [(0, n)]
    threshold = max(1e-5, float(np.percentile(energies, 25)) * 0.5)
    quiet = np.where(energies < threshold)[0]
    if len(quiet) == 0:
        return [(0, n)]
    # Find longest quiet gap in the middle 60% of the turn
    lo, hi = int(len(energies) * 0.2), int(len(energies) * 0.8)
    mid_quiet = [q for q in quiet if lo <= q <= hi]
    if not mid_quiet:
        return [(0, n)]
    cut_frame = mid_quiet[len(mid_quiet) // 2]
    cut = cut_frame * frame
    if cut < min_part_s * SAMPLE_RATE or n - cut < min_part_s * SAMPLE_RATE:
        return [(0, n)]
    return [(0, cut), (cut, n)]
