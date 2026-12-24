"""Verification tests for Synnio 20-speaker data-driven intelligence engine."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.analyzer.rules import analyze_and_append_turn
from app.demo_data import build_demo_meeting
from app.models import MeetingState, Speaker


def test_20_speaker_data_driven_meeting():
    state = build_demo_meeting()
    assert len(state.speakers) == 20, f"Expected 20 speakers, got {len(state.speakers)}"
    assert len(state.utterances) >= 40
    assert len(state.topics) >= 4
    assert len(state.conflicts) >= 3
    assert len(state.ideas) >= 5
    assert len(state.influence_edges) >= 10
    assert state.analytics.summary.short_summary != ""
    assert state.analytics.most_influential_speaker_id is not None
    print(
        f"OK: 20-speaker data-driven meeting verified "
        f"(speakers={len(state.speakers)}, turns={len(state.utterances)}, "
        f"topics={len(state.topics)}, ideas={len(state.ideas)}, "
        f"conflicts={len(state.conflicts)}, edges={len(state.influence_edges)}, "
        f"top={state.analytics.most_influential_speaker_id})"
    )


def test_live_turn_analysis_detects_idea_conflict_and_topic_shift():
    state = MeetingState(
        id="test-mtg",
        title="Test",
        created_at="2026-01-01T00:00:00Z",
        updated_at="2026-01-01T00:00:00Z",
    )
    a = Speaker(id="S1", name="Alice", role="PM", color="#2563EB", initials="AL")
    b = Speaker(id="S2", name="Bob", role="Eng", color="#E11D48", initials="BO")
    c = Speaker(id="S3", name="Cara", role="Design", color="#059669", initials="CA")
    state.speakers.extend([a, b, c])

    analyze_and_append_turn(state, a, "I think we should launch the mobile app on February 15th.")
    assert len(state.ideas) == 1
    assert state.ideas[0].originator_id == "S1"

    analyze_and_append_turn(state, b, "I disagree with Alice. Launching in February is risky because of bugs.")
    assert len(state.conflicts) == 1
    assert state.conflicts[0].speaker_a_id == "S1"
    assert state.conflicts[0].speaker_b_id == "S2"

    analyze_and_append_turn(state, c, "Moving on to pricing strategy, let's offer a free trial and paid pro tier.")
    assert len(state.topics) == 2
    assert state.utterances[-1].is_topic_shift is True
    assert state.analytics.topic_shifts == 1
    assert "Alice" in state.analytics.summary.short_summary or "Cara" in state.analytics.summary.short_summary
    print("OK: Live turn analyzer verified")


if __name__ == "__main__":
    test_20_speaker_data_driven_meeting()
    test_live_turn_analysis_detects_idea_conflict_and_topic_shift()
