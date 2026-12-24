"""Pydantic v2 contract models for Synnio meetings, speakers, ideas, conflicts & graphs."""

from __future__ import annotations

from typing import Any, Literal
from pydantic import BaseModel, Field

SPEAKER_PALETTE: list[str] = [
    "#2563EB",  # 1. cobalt blue
    "#E11D48",  # 2. crimson rose
    "#059669",  # 3. emerald
    "#D97706",  # 4. amber marigold
    "#7C3AED",  # 5. violet
    "#0891B2",  # 6. peacock cyan
    "#EA580C",  # 7. terracotta orange
    "#DB2777",  # 8. rani pink
    "#4F46E5",  # 9. indigo
    "#65A30D",  # 10. lime parrot
    "#0D9488",  # 11. teal
    "#B45309",  # 12. bronze
    "#0284C7",  # 13. sky blue
    "#C026D3",  # 14. fuchsia
    "#16A34A",  # 15. green
    "#DC2626",  # 16. red
    "#9333EA",  # 17. purple
    "#CA8A04",  # 18. gold
    "#475569",  # 19. slate steel
    "#BE185D",  # 20. magenta berry
]

TOPIC_PALETTE: list[str] = [
    "#3B82F6",
    "#8B5CF6",
    "#10B981",
    "#F59E0B",
    "#EC4899",
    "#06B6D4",
    "#F97316",
    "#6366F1",
]

IdeaStatus = Literal["proposed", "building", "adopted", "compromise", "superseded", "rejected"]
ConflictStatus = Literal["open", "resolved", "compromise"]
ConflictSeverity = Literal["low", "medium", "high"]
EdgeKind = Literal["supports", "builds_on", "adopts", "challenges", "redirects_topic"]
Sentiment = Literal["positive", "neutral", "skeptical", "urgent"]


class Speaker(BaseModel):
    id: str
    name: str
    role: str = "Participant"
    color: str
    initials: str
    first_seq: int | None = None
    turn_count: int = 0
    word_count: int = 0
    speaking_seconds: float = 0.0
    ideas_proposed: int = 0
    ideas_adopted: int = 0
    conflicts_involved: int = 0
    topic_shifts_led: int = 0
    support_received: int = 0
    built_upon_count: int = 0
    influence_score: float = 0.0
    influence_rank: int = 0


class Utterance(BaseModel):
    id: str
    seq: int
    timestamp_s: float
    duration_s: float
    speaker_id: str
    text: str
    topic_id: str
    sentiment: Sentiment = "neutral"
    tags: list[str] = Field(default_factory=list)
    idea_ids: list[str] = Field(default_factory=list)
    conflict_ids: list[str] = Field(default_factory=list)
    is_topic_shift: bool = False
    is_first_mention_of_topic: bool = False
    influenced_by_speaker_id: str | None = None
    source: str = "demo"


class Idea(BaseModel):
    id: str
    title: str
    summary: str
    originator_id: str
    first_seq: int
    first_timestamp_s: float
    topic_id: str
    status: IdeaStatus = "proposed"
    parent_idea_id: str | None = None
    supporter_ids: list[str] = Field(default_factory=list)
    opponent_ids: list[str] = Field(default_factory=list)
    refined_by_ids: list[str] = Field(default_factory=list)
    influence_weight: float = 1.0
    outcome_note: str = ""
    keywords: list[str] = Field(default_factory=list)


class Conflict(BaseModel):
    id: str
    topic_id: str
    title: str
    summary: str
    speaker_a_id: str
    speaker_b_id: str
    utterance_a_id: str
    utterance_b_id: str
    idea_a_id: str | None = None
    idea_b_id: str | None = None
    seq: int
    severity: ConflictSeverity = "medium"
    status: ConflictStatus = "open"
    resolution_note: str = ""
    resolved_by_speaker_id: str | None = None


class TopicSegment(BaseModel):
    id: str
    order: int
    label: str
    summary: str
    color: str
    start_seq: int
    end_seq: int
    start_timestamp_s: float
    end_timestamp_s: float
    initiated_by_speaker_id: str
    trigger_utterance_id: str
    keywords: list[str] = Field(default_factory=list)
    turn_count: int = 0
    speaker_ids: list[str] = Field(default_factory=list)


class InfluenceEdge(BaseModel):
    id: str
    source_speaker_id: str
    target_speaker_id: str
    weight: float
    kind: EdgeKind
    label: str
    evidence_seqs: list[int] = Field(default_factory=list)


class InsightHighlight(BaseModel):
    kind: Literal["top_influencer", "quiet_influencer", "idea_champion", "conflict_hotspot", "topic_driver"]
    title: str
    detail: str
    speaker_id: str | None = None
    metric: str = ""


class MeetingSummaryReport(BaseModel):
    short_summary: str = ""
    suggested_title: str = ""
    conclusion: str = ""
    speaker_relations: list[str] = Field(default_factory=list)
    references: list[dict[str, Any]] = Field(default_factory=list)
    key_decisions: list[str] = Field(default_factory=list)
    open_issues: list[str] = Field(default_factory=list)
    action_items: list[str] = Field(default_factory=list)
    topic_arc: list[str] = Field(default_factory=list)
    top_influencer_summary: str = ""


class MeetingAnalytics(BaseModel):
    most_influential_speaker_id: str | None = None
    idea_champion_speaker_id: str | None = None
    topic_driver_speaker_id: str | None = None
    most_talkative_speaker_id: str | None = None
    total_speakers: int = 0
    total_turns: int = 0
    total_words: int = 0
    total_duration_s: float = 0.0
    total_ideas: int = 0
    adopted_ideas: int = 0
    open_conflicts: int = 0
    resolved_conflicts: int = 0
    topic_shifts: int = 0
    speaking_vs_influence: list[dict[str, Any]] = Field(default_factory=list)
    topic_participation: list[dict[str, Any]] = Field(default_factory=list)
    topic_transitions: list[dict[str, Any]] = Field(default_factory=list)
    conflict_pairs: list[dict[str, Any]] = Field(default_factory=list)
    insights: list[InsightHighlight] = Field(default_factory=list)
    summary: MeetingSummaryReport = Field(default_factory=MeetingSummaryReport)


class MeetingState(BaseModel):
    id: str
    title: str
    description: str = ""
    status: Literal["live", "paused", "completed"] = "live"
    created_at: str
    updated_at: str
    active_topic_id: str | None = None
    speakers: list[Speaker] = Field(default_factory=list)
    utterances: list[Utterance] = Field(default_factory=list)
    ideas: list[Idea] = Field(default_factory=list)
    conflicts: list[Conflict] = Field(default_factory=list)
    topics: list[TopicSegment] = Field(default_factory=list)
    influence_edges: list[InfluenceEdge] = Field(default_factory=list)
    analytics: MeetingAnalytics = Field(default_factory=MeetingAnalytics)


class MeetingSummary(BaseModel):
    id: str
    title: str
    description: str
    status: str
    created_at: str
    updated_at: str
    speaker_count: int
    turn_count: int
    conflict_count: int
    topic_count: int
    idea_count: int


class AddTurnRequest(BaseModel):
    speaker_name: str
    speaker_role: str = "Participant"
    text: str
    duration_s: float | None = None
    topic_hint: str | None = None
    source: str = "live_input"


class CreateMeetingRequest(BaseModel):
    title: str
    description: str = ""


class ResolveConflictRequest(BaseModel):
    status: ConflictStatus = "resolved"
    resolution_note: str = ""
    resolved_by_speaker_id: str | None = None


class UpdateIdeaRequest(BaseModel):
    status: IdeaStatus
    outcome_note: str = ""
