export type IdeaStatus =
  | "proposed"
  | "building"
  | "adopted"
  | "compromise"
  | "superseded"
  | "rejected";

export type ConflictStatus = "open" | "resolved" | "compromise";
export type ConflictSeverity = "low" | "medium" | "high";
export type EdgeKind =
  | "supports"
  | "builds_on"
  | "adopts"
  | "challenges"
  | "redirects_topic";
export type Sentiment = "positive" | "neutral" | "skeptical" | "urgent";

export interface Speaker {
  id: string;
  name: string;
  role: string;
  color: string;
  initials: string;
  first_seq: number | null;
  turn_count: number;
  word_count: number;
  speaking_seconds: number;
  ideas_proposed: number;
  ideas_adopted: number;
  conflicts_involved: number;
  topic_shifts_led: number;
  support_received: number;
  built_upon_count: number;
  influence_score: number;
  influence_rank: number;
}

export interface Utterance {
  id: string;
  seq: number;
  timestamp_s: number;
  duration_s: number;
  speaker_id: string;
  text: string;
  topic_id: string;
  sentiment: Sentiment;
  tags: string[];
  idea_ids: string[];
  conflict_ids: string[];
  is_topic_shift: boolean;
  is_first_mention_of_topic: boolean;
  influenced_by_speaker_id: string | null;
  source: string;
}

export interface Idea {
  id: string;
  title: string;
  summary: string;
  originator_id: string;
  first_seq: number;
  first_timestamp_s: number;
  topic_id: string;
  status: IdeaStatus;
  parent_idea_id: string | null;
  supporter_ids: string[];
  opponent_ids: string[];
  refined_by_ids: string[];
  influence_weight: number;
  outcome_note: string;
  keywords: string[];
}

export interface Conflict {
  id: string;
  topic_id: string;
  title: string;
  summary: string;
  speaker_a_id: string;
  speaker_b_id: string;
  utterance_a_id: string;
  utterance_b_id: string;
  idea_a_id: string | null;
  idea_b_id: string | null;
  seq: number;
  severity: ConflictSeverity;
  status: ConflictStatus;
  resolution_note: string;
  resolved_by_speaker_id: string | null;
}

export interface TopicSegment {
  id: string;
  order: number;
  label: string;
  summary: string;
  color: string;
  start_seq: number;
  end_seq: number;
  start_timestamp_s: number;
  end_timestamp_s: number;
  initiated_by_speaker_id: string;
  trigger_utterance_id: string;
  keywords: string[];
  turn_count: number;
  speaker_ids: string[];
}

export interface InfluenceEdge {
  id: string;
  source_speaker_id: string;
  target_speaker_id: string;
  weight: number;
  kind: EdgeKind;
  label: string;
  evidence_seqs: number[];
}

export interface InsightHighlight {
  kind:
    | "top_influencer"
    | "quiet_influencer"
    | "idea_champion"
    | "conflict_hotspot"
    | "topic_driver";
  title: string;
  detail: string;
  speaker_id: string | null;
  metric: string;
}

export interface SpeakingVsInfluenceItem {
  speakerId: string;
  name: string;
  fullName: string;
  color: string;
  speakingShare: number;
  wordShare: number;
  influenceScore: number;
  turns: number;
  ideasProposed: number;
  ideasAdopted: number;
  supportReceived: number;
  builtUpon: number;
  topicShifts: number;
}

export interface TopicTransition {
  from: string;
  to: string;
  fromColor: string;
  toColor: string;
  bySpeakerId: string;
  bySpeakerName: string;
  bySpeakerColor: string;
  seq: number;
  timestamp: number;
}

export interface ConflictPair {
  speakerA: string;
  speakerB: string;
  colorA: string;
  colorB: string;
  count: number;
}

export interface SummaryReference {
  kind: string;
  seq: number;
  speaker: string;
  color: string;
  label: string;
  quote: string;
}

export interface MeetingSummaryReport {
  short_summary: string;
  suggested_title?: string;
  conclusion?: string;
  speaker_relations?: string[];
  references?: SummaryReference[];
  key_decisions: string[];
  open_issues: string[];
  action_items: string[];
  topic_arc: string[];
  top_influencer_summary: string;
}

export interface MeetingAnalytics {
  most_influential_speaker_id: string | null;
  idea_champion_speaker_id: string | null;
  topic_driver_speaker_id: string | null;
  most_talkative_speaker_id: string | null;
  total_speakers: number;
  total_turns: number;
  total_words: number;
  total_duration_s: number;
  total_ideas: number;
  adopted_ideas: number;
  open_conflicts: number;
  resolved_conflicts: number;
  topic_shifts: number;
  speaking_vs_influence: SpeakingVsInfluenceItem[];
  topic_participation: Record<string, string | number>[];
  topic_transitions: TopicTransition[];
  conflict_pairs: ConflictPair[];
  insights: InsightHighlight[];
  summary: MeetingSummaryReport;
}

export interface MeetingState {
  id: string;
  title: string;
  description: string;
  status: "live" | "paused" | "completed";
  created_at: string;
  updated_at: string;
  active_topic_id: string | null;
  speakers: Speaker[];
  utterances: Utterance[];
  ideas: Idea[];
  conflicts: Conflict[];
  topics: TopicSegment[];
  influence_edges: InfluenceEdge[];
  analytics: MeetingAnalytics;
}

export interface MeetingSummary {
  id: string;
  title: string;
  description: string;
  status: string;
  created_at: string;
  updated_at: string;
  speaker_count: number;
  turn_count: number;
  conflict_count: number;
  topic_count: number;
  idea_count: number;
}

export interface SystemStatus {
  llm: {
    mode: string;
    provider: string;
    resting: boolean;
  };
  active_meeting_id: string;
  connected_clients: number;
  playback_running: boolean;
  audio_pipeline?: {
    browser_live_asr: boolean;
    browser_voice_clustering: boolean;
    server_sherpa_onnx: boolean;
    server_whisper: boolean;
  };
}
