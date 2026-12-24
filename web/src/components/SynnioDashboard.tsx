import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Copy,
  Crown,
  FileText,
  GitBranch,
  LayoutDashboard,
  Lightbulb,
  Link2,
  Network,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Settings,
  Square,
  TrendingUp,
  Users,
} from "lucide-react";
import type { ActiveTab } from "../store/useMeetingStore";
import type {
  ConflictStatus,
  IdeaStatus,
  MeetingState,
  MeetingSummary,
  SystemStatus,
} from "../types";
import { LiveRecorder } from "./LiveRecorder";
import { OverviewTab } from "./OverviewTab";
import { InfluenceGraphTab } from "./InfluenceGraphTab";
import { ConflictsTab } from "./ConflictsTab";
import { TopicsTab } from "./TopicsTab";
import { HistoryTab } from "./HistoryTab";
import { GuideTab } from "./GuideTab";

export type DashboardSection = "home" | "guide" | ActiveTab;

interface SynnioDashboardProps {
  meeting: MeetingState;
  meetings: MeetingSummary[];
  system: SystemStatus | null;
  connected: boolean;
  isPlayingDemo: boolean;
  selectedSpeakerId: string | null;
  selectedTopicId: string | null;
  section: DashboardSection;
  onChangeSection: (sec: DashboardSection) => void;
  onSelectSpeaker: (id: string | null) => void;
  onSelectTopic: (id: string | null) => void;
  onPlayDemo: () => void;
  onStopDemo: () => void;
  onLoadDemo: () => Promise<void>;
  onOpenComposer: () => void;
  onMeetingUpdated: (meeting: MeetingState) => void;
  autoStartSignal?: number;
  onAddTurn: (payload: {
    speaker_name: string;
    speaker_role?: string;
    text: string;
    topic_hint?: string;
    duration_s?: number;
    source?: string;
  }) => Promise<void>;
  onCreateMeeting: (title: string, description: string) => Promise<void>;
  onActivateMeeting: (id: string) => Promise<void>;
  onDeleteMeeting: (id: string) => Promise<void>;
  onImportTranscript: (file: File, title?: string) => Promise<void>;
  onUploadAudio: (file: File, title?: string) => Promise<void>;
  onRenameSpeaker: (speakerId: string, name: string, role?: string) => Promise<void>;
  onMergeSpeakers: (sourceId: string, targetId: string) => Promise<void>;
  onResolveConflict: (id: string, status: ConflictStatus) => Promise<void>;
  onUpdateIdeaStatus: (id: string, status: IdeaStatus) => Promise<void>;
}

const SIDEBAR_ITEMS: { id: DashboardSection; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "home", label: "Dashboard", icon: LayoutDashboard },
  { id: "overview", label: "Order & Timeline", icon: TrendingUp },
  { id: "influence", label: "Influence Graph", icon: Network },
  { id: "conflicts", label: "Conflicts", icon: AlertTriangle },
  { id: "topics", label: "Topics & Flow", icon: GitBranch },
  { id: "history", label: "Speakers & Audio", icon: Settings },
  { id: "guide", label: "About & Guide", icon: BookOpen },
];

export const SynnioDashboard: React.FC<SynnioDashboardProps> = ({
  meeting,
  meetings,
  system,
  connected,
  isPlayingDemo,
  selectedSpeakerId,
  selectedTopicId,
  section,
  onChangeSection,
  onSelectSpeaker,
  onSelectTopic,
  onPlayDemo,
  onStopDemo,
  onLoadDemo,
  onOpenComposer,
  onMeetingUpdated,
  autoStartSignal = 0,
  onCreateMeeting,
  onActivateMeeting,
  onDeleteMeeting,
  onImportTranscript,
  onUploadAudio,
  onRenameSpeaker,
  onMergeSpeakers,
  onResolveConflict,
  onUpdateIdeaStatus,
}) => {
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameVal, setRenameVal] = useState("");
  const spkMap = Object.fromEntries(meeting.speakers.map((s) => [s.id, s]));
  const topInf = meeting.analytics.most_influential_speaker_id
    ? spkMap[meeting.analytics.most_influential_speaker_id]
    : null;

  const top5Speakers = [...meeting.speakers]
    .sort((a, b) => b.influence_score - a.influence_score)
    .slice(0, 5);

  const maxScore = Math.max(1, ...top5Speakers.map((s) => s.influence_score));

  return (
    <div
      className="w-full max-w-[1280px] mx-auto rounded-[18px] bg-[#151210] border border-[#e7bd64]/18 shadow-[0_32px_90px_rgba(0,0,0,0.72)] overflow-hidden flex flex-col lg:flex-row"
      style={{ maxHeight: "calc(100vh - max(96px, calc(108 * var(--u))))" }}
    >
      {/* Left Sidebar */}
      <aside className="hidden lg:flex w-[224px] shrink-0 flex-col bg-[#110e0b] border-r border-[#e7bd64]/12 p-4 gap-1.5">
        <div className="px-2.5 pb-3 mb-1 border-b border-[#e7bd64]/10">
          <div className="text-[11px] uppercase tracking-[0.2em] text-[#e7bd64]/80 font-medium">
            Active Session
          </div>
          <div className="text-xs font-medium text-[#f5f4f7] truncate mt-1">
            {meeting.title}
          </div>
          <div className="flex items-center gap-1.5 mt-2">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                connected ? "bg-[#e7bd64]" : "bg-amber-700"
              }`}
            />
            <span className="text-[10px] font-mono text-[#f5f4f7]/55 uppercase">
              {connected ? "Live Sync" : "Reconnecting"}
            </span>
          </div>
        </div>

        {SIDEBAR_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onChangeSection(item.id)}
              className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium transition cursor-pointer ${
                active
                  ? "gold-gradient-bg text-[#0e0904] font-semibold shadow-lg shadow-[#e7bd64]/15"
                  : "text-[#f5f4f7]/65 hover:text-[#f5f4f7] hover:bg-white/5"
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
              {item.id === "conflicts" && meeting.conflicts.length > 0 && (
                <span
                  className={`ml-auto text-[10px] font-mono px-1.5 py-0.5 rounded-full ${
                    active ? "bg-[#0e0904]/20 text-[#0e0904]" : "bg-white/10 text-[#e7bd64]"
                  }`}
                >
                  {meeting.conflicts.length}
                </span>
              )}
            </button>
          );
        })}

        <div className="mt-auto pt-3 border-t border-[#e7bd64]/10 text-[10px] text-[#f5f4f7]/45 space-y-1 px-2">
          <div>Engine: {system?.llm?.provider || "Local Rules"}</div>
          <div>ASR: {system?.audio_pipeline?.server_whisper ? "Whisper (Real Audio)" : "Browser Live"}</div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* Mobile Section Pills */}
        <div className="lg:hidden flex items-center gap-1.5 overflow-x-auto custom-scrollbar px-4 pt-3 pb-2 border-b border-[#e7bd64]/10">
          {SIDEBAR_ITEMS.map((item) => {
            const active = section === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onChangeSection(item.id)}
                className={`px-3 py-1.5 rounded-full text-[11px] font-medium whitespace-nowrap transition cursor-pointer ${
                  active
                    ? "gold-gradient-bg text-[#0e0904] font-semibold"
                    : "bg-white/5 text-[#f5f4f7]/70"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        {/* Dashboard Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 sm:px-5 py-3 border-b border-[#e7bd64]/12 bg-[#130f0c]">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-1 rounded-full bg-[#e7bd64]/12 text-[#f7e6c4] border border-[#e7bd64]/25">
              <Users className="w-3 h-3 text-[#e7bd64]" />
              {meeting.analytics.total_speakers} Speakers
            </span>
            <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-1 rounded-full bg-white/5 text-[#f5f4f7]/75 border border-white/10">
              {meeting.analytics.total_turns} Turns
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={async () => {
                const url = `${window.location.origin}/?meeting=${encodeURIComponent(meeting.id)}`;
                try {
                  await navigator.clipboard.writeText(url);
                } catch {
                  window.prompt("Copy shareable link:", url);
                }
                setCopiedShare(true);
                window.setTimeout(() => setCopiedShare(false), 1800);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/6 hover:bg-white/12 text-[#f7e6c4] text-[11px] font-medium border border-[#e7bd64]/20 transition cursor-pointer"
              title="Copy shareable link to this meeting"
            >
              <Link2 className="w-3 h-3" /> {copiedShare ? "Copied!" : "Share"}
            </button>
            <a
              href="/api/export/doc"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/6 hover:bg-white/12 text-[#f5f4f7]/85 text-[11px] font-medium border border-white/10 transition"
              title="Download formatted Word document (.doc)"
            >
              <FileText className="w-3 h-3 text-[#e7bd64]" /> Word
            </a>
            {isPlayingDemo ? (
              <button
                onClick={onStopDemo}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-rose-600/90 hover:bg-rose-500 text-white text-[11px] font-semibold transition cursor-pointer"
              >
                <Square className="w-3 h-3" /> Stop Stream
              </button>
            ) : (
              <button
                onClick={onPlayDemo}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full gold-gradient-bg text-[#0e0904] text-[11px] font-semibold transition cursor-pointer hover:brightness-110"
              >
                <Play className="w-3 h-3" /> Sample Stream
              </button>
            )}
            <button
              onClick={onLoadDemo}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/6 hover:bg-white/12 text-[#f5f4f7]/85 text-[11px] font-medium border border-white/10 transition cursor-pointer"
              title="Load the built-in 20-speaker sample dataset"
            >
              <RotateCcw className="w-3 h-3" /> Load Sample Demo
            </button>
            <button
              onClick={onOpenComposer}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#282420] hover:bg-[#352f29] text-[#f7e6c4] text-[11px] font-medium border border-[#e7bd64]/25 transition cursor-pointer"
            >
              <Plus className="w-3 h-3" /> Add Turn
            </button>
          </div>
        </div>

        {/* Scrollable Inner Studio Canvas */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-4 sm:p-5 space-y-5">
          {/* Real Microphone Audio Recorder (sends real WAV to Whisper!) */}
          <LiveRecorder
            onMeetingUpdated={onMeetingUpdated}
            onRenameSpeaker={onRenameSpeaker}
            onOpenGuide={() => onChangeSection("guide")}
            autoStartSignal={autoStartSignal}
          />

          {section === "home" && (
            <div className="space-y-4">
              {/* KPI Row */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="rounded-xl bg-[#1b1612] border border-[#e7bd64]/12 p-4">
                  <div className="text-[11px] text-[#f5f4f7]/55 mb-1">Total Turns</div>
                  <div className="text-2xl font-medium tracking-tight text-[#f5f4f7]">
                    {meeting.analytics.total_turns}
                  </div>
                  <span className="inline-block mt-1.5 text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#e7bd64]/15 text-[#f7e6c4]">
                    {Math.round(meeting.analytics.total_duration_s)}s speech
                  </span>
                </div>
                <div className="rounded-xl bg-[#1b1612] border border-[#e7bd64]/12 p-4">
                  <div className="text-[11px] text-[#f5f4f7]/55 mb-1">Ideas Adopted</div>
                  <div className="text-2xl font-medium tracking-tight text-[#f5f4f7]">
                    {meeting.analytics.adopted_ideas}
                    <span className="text-sm text-[#f5f4f7]/45"> / {meeting.analytics.total_ideas}</span>
                  </div>
                  <span className="inline-block mt-1.5 text-[10px] font-mono px-2 py-0.5 rounded-full bg-white/8 text-[#f7e6c4]">
                    {meeting.analytics.total_ideas
                      ? Math.round((meeting.analytics.adopted_ideas / meeting.analytics.total_ideas) * 100)
                      : 0}% rate
                  </span>
                </div>
                <div className="rounded-xl bg-[#1b1612] border border-[#e7bd64]/12 p-4">
                  <div className="text-[11px] text-[#f5f4f7]/55 mb-1">Conflicts</div>
                  <div className="text-2xl font-medium tracking-tight text-[#f5f4f7]">
                    {meeting.conflicts.length}
                  </div>
                  <span className="inline-block mt-1.5 text-[10px] font-mono px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300">
                    {meeting.analytics.open_conflicts} open
                  </span>
                </div>
                <div className="rounded-xl bg-[#1b1612] border border-[#e7bd64]/12 p-4">
                  <div className="text-[11px] text-[#f5f4f7]/55 mb-1">Topic Shifts</div>
                  <div className="text-2xl font-medium tracking-tight text-[#f5f4f7]">
                    {meeting.analytics.topic_shifts}
                  </div>
                  <span className="inline-block mt-1.5 text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#e7bd64]/12 text-[#e7bd64]">
                    {meeting.topics.length} topics
                  </span>
                </div>
              </div>

              {/* Most Influential Voice Highlight Bar */}
              <div className="rounded-xl bg-gradient-to-r from-[#241c13] via-[#1d1712] to-[#1b1612] border border-[#e7bd64]/28 px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full gold-gradient-bg flex items-center justify-center text-[#0e0904] shrink-0">
                    <Crown className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-[0.2em] text-[#e7bd64] font-medium">
                      Most Influential Voice
                    </div>
                    <div className="text-lg font-medium text-[#f5f4f7]">
                      {topInf ? `${topInf.name} · ${topInf.influence_score.toFixed(0)}/100` : "Record a meeting to analyze"}
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => onChangeSection("influence")}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#f5f4f7] text-[#0e0904] text-xs font-semibold hover:bg-[#f7e6c4] transition cursor-pointer"
                >
                  Open Influence Graph <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Descending 5 Gold 3D Bars + Short Summary */}
              <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
                <div className="lg:col-span-3 rounded-xl bg-[#1b1612] border border-[#e7bd64]/12 p-5">
                  <div className="flex items-center justify-between mb-5">
                    <div>
                      <div className="text-sm font-medium text-[#f5f4f7]">
                        Top 5 Influence Leaders
                      </div>
                      <div className="text-[11px] text-[#f5f4f7]/50">
                        Ranked dynamically by adopted ideas, peer support & topic shifts
                      </div>
                    </div>
                    <button
                      onClick={() => onChangeSection("overview")}
                      className="text-[11px] text-[#e7bd64] hover:underline cursor-pointer"
                    >
                      View Timeline →
                    </button>
                  </div>

                  <div className="h-[190px] flex items-end justify-around gap-3 pt-4 px-2 border-b border-white/10">
                    {top5Speakers.map((s) => {
                      const pct = Math.max(14, Math.round((s.influence_score / maxScore) * 100));
                      return (
                        <button
                          key={s.id}
                          onClick={() => {
                            onSelectSpeaker(s.id);
                            onChangeSection("influence");
                          }}
                          className="flex-1 flex flex-col items-center justify-end h-full group cursor-pointer"
                          title={`${s.name}: ${s.influence_score}/100`}
                        >
                          <span
                            className="text-[11px] font-mono font-semibold mb-1.5"
                            style={{ color: s.color }}
                          >
                            {s.influence_score.toFixed(0)}
                          </span>
                          <div
                            className="w-full max-w-[54px] rounded-t-md transition-all duration-500 group-hover:brightness-115 shadow-lg"
                            style={{
                              height: `${pct}%`,
                              background: `linear-gradient(180deg, ${s.color} 0%, ${s.color}88 100%)`,
                              boxShadow: `0 6px 22px ${s.color}40`,
                            }}
                          />
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex justify-around gap-3 pt-2.5 px-2">
                    {top5Speakers.map((s) => (
                      <div key={s.id} className="flex-1 text-center text-[11px] font-semibold truncate flex items-center justify-center gap-1" style={{ color: s.color }}>
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                        {s.name.split(" ")[0]}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Short Summary Card */}
                <div className="lg:col-span-2 rounded-xl bg-[#1b1612] border border-[#e7bd64]/12 p-5 flex flex-col">
                  <div className="flex items-center justify-between mb-3">
                    <div className="text-sm font-medium text-[#f5f4f7]">
                      Short Meeting Summary
                    </div>
                    <button
                      onClick={() => {
                        navigator.clipboard?.writeText(meeting.analytics.summary.short_summary);
                        setCopiedSummary(true);
                        window.setTimeout(() => setCopiedSummary(false), 1600);
                      }}
                      className="inline-flex items-center gap-1 text-[10px] px-2 py-1 rounded-md bg-white/6 hover:bg-white/12 text-[#f7e6c4] cursor-pointer"
                    >
                      <Copy className="w-3 h-3" /> {copiedSummary ? "Copied" : "Copy"}
                    </button>
                  </div>
                  <p className="text-xs text-[#f5f4f7]/72 leading-relaxed mb-4">
                    {meeting.analytics.summary.short_summary ||
                      "No summary yet. Record a meeting or upload audio to generate insights."}
                  </p>
                  <div className="mt-auto space-y-2 pt-3 border-t border-white/8">
                    {meeting.analytics.insights.slice(0, 2).map((ins, i) => (
                      <div key={i} className="text-[11px] flex items-start gap-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#e7bd64] mt-1.5 shrink-0" />
                        <span className="text-[#f5f4f7]/75 leading-snug">
                          <strong className="text-[#f5f4f7]">{ins.title}.</strong> {ins.detail}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Speaking Time & Turn Count by Color-Coded Speaker */}
              {meeting.speakers.length > 0 && (
                <div className="rounded-xl bg-[#1b1612] border border-[#e7bd64]/12 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div>
                      <div className="text-sm font-medium text-[#f5f4f7]">
                        Who Spoke &amp; How Much (Unique Color per Person)
                      </div>
                      <div className="text-[11px] text-[#f5f4f7]/50">
                        Each speaker has their own color across bars, influence graph, timeline, and citations.
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {[...meeting.speakers]
                      .sort((a, b) => b.speaking_seconds - a.speaking_seconds)
                      .map((s) => {
                        const totalSec = Math.max(1, meeting.analytics.total_duration_s);
                        const share = Math.round((s.speaking_seconds / totalSec) * 100);
                        return (
                          <div
                            key={s.id}
                            onClick={() => {
                              if (renamingId !== s.id) {
                                onSelectSpeaker(s.id);
                                onChangeSection("overview");
                              }
                            }}
                            className="text-left rounded-lg bg-[#14100d] border border-white/8 hover:border-white/25 p-2.5 transition cursor-pointer"
                          >
                            <div className="flex items-center gap-2 mb-1.5">
                              <span
                                className="w-6 h-6 rounded-full text-[9px] font-bold text-white flex items-center justify-center shrink-0"
                                style={{ backgroundColor: s.color }}
                              >
                                {s.initials}
                              </span>
                              {renamingId === s.id ? (
                                <form
                                  className="flex-1 flex gap-1 min-w-0"
                                  onClick={(e) => e.stopPropagation()}
                                    onSubmit={async (e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      if (renameVal.trim()) {
                                        await onRenameSpeaker(s.id, renameVal.trim());
                                      }
                                      setRenamingId(null);
                                    }}
                                >
                                  <input
                                    autoFocus
                                    value={renameVal}
                                    onChange={(e) => setRenameVal(e.target.value)}
                                    className="flex-1 min-w-0 rounded bg-[#0e0904] border border-[#e7bd64]/50 px-1.5 py-0.5 text-[11px] text-white focus:outline-none"
                                  />
                                  <button type="submit" className="text-[10px] px-1.5 rounded bg-[#e7bd64] text-[#0e0904] font-semibold cursor-pointer">
                                    OK
                                  </button>
                                </form>
                              ) : (
                                <>
                                  <span className="text-xs font-semibold truncate flex-1" style={{ color: s.color }}>
                                    {s.name}
                                  </span>
                                  <span
                                    role="button"
                                    tabIndex={0}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setRenamingId(s.id);
                                      setRenameVal(s.name);
                                    }}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") {
                                        e.stopPropagation();
                                        setRenamingId(s.id);
                                        setRenameVal(s.name);
                                      }
                                    }}
                                    title="Rename speaker (e.g. A, B, C, or student name)"
                                    className="p-0.5 rounded hover:bg-white/10 text-[#f5f4f7]/45 hover:text-[#e7bd64] cursor-pointer"
                                  >
                                    <Pencil className="w-3 h-3" />
                                  </span>
                                </>
                              )}
                            </div>
                            <div className="h-1.5 w-full bg-white/8 rounded-full overflow-hidden mb-1">
                              <div
                                className="h-full rounded-full"
                                style={{ width: `${Math.max(6, share)}%`, backgroundColor: s.color }}
                              />
                            </div>
                            <div className="flex items-center justify-between text-[10px] font-mono text-[#f5f4f7]/60">
                              <span>{s.turn_count} turns</span>
                              <span>{s.speaking_seconds.toFixed(0)}s ({share}%)</span>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* Conclusion, Speaker Relations & Exact References */}
              {(meeting.analytics.summary.conclusion ||
                (meeting.analytics.summary.references && meeting.analytics.summary.references.length > 0)) && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="rounded-xl bg-[#1b1612] border border-[#e7bd64]/14 p-5 space-y-3">
                    <div className="text-sm font-medium text-[#f7e6c4]">
                      Conclusion &amp; Speaker Relations
                    </div>
                    {meeting.analytics.summary.conclusion && (
                      <p className="text-xs text-[#f5f4f7]/80 leading-relaxed">
                        {meeting.analytics.summary.conclusion}
                      </p>
                    )}
                    {meeting.analytics.summary.speaker_relations &&
                      meeting.analytics.summary.speaker_relations.length > 0 && (
                        <ul className="space-y-1.5 pt-2 border-t border-white/8 text-[11px] text-[#f5f4f7]/72">
                          {meeting.analytics.summary.speaker_relations.slice(0, 6).map((rel, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#e7bd64] mt-1.5 shrink-0" />
                              <span>{rel}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                  </div>

                  <div className="rounded-xl bg-[#1b1612] border border-[#e7bd64]/14 p-5 space-y-3">
                    <div className="text-sm font-medium text-[#f7e6c4]">
                      Key Quote References
                    </div>
                    <div className="space-y-2 max-h-[240px] overflow-y-auto custom-scrollbar pr-1">
                      {(meeting.analytics.summary.references || []).map((ref, i) => (
                        <div
                          key={i}
                          className="rounded-lg bg-[#14100d] border-l-2 p-2.5 text-[11px]"
                          style={{ borderLeftColor: ref.color }}
                        >
                          <div className="flex items-center justify-between gap-2 mb-0.5">
                            <span className="font-semibold" style={{ color: ref.color }}>
                              {ref.speaker}
                            </span>
                            <span className="font-mono text-[10px] text-[#f5f4f7]/45">
                              Turn #{ref.seq} · {ref.label}
                            </span>
                          </div>
                          <p className="text-[#f5f4f7]/72 italic leading-snug">
                            &ldquo;{ref.quote}&rdquo;
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* 4-Tile Key Agenda Moments */}
              <div>
                <div className="text-xs uppercase tracking-[0.18em] text-[#f5f4f7]/50 font-medium mb-2.5">
                  Key Agenda Moments
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  {meeting.topics.slice(0, 4).map((t) => {
                    const initiator = spkMap[t.initiated_by_speaker_id];
                    return (
                      <button
                        key={t.id}
                        onClick={() => {
                          onSelectTopic(t.id);
                          onChangeSection("overview");
                        }}
                        className="text-left rounded-xl bg-[#1b1612] hover:bg-[#221c16] border border-[#e7bd64]/12 hover:border-[#e7bd64]/35 p-3.5 transition cursor-pointer"
                      >
                        <div className="flex items-center justify-between text-[10px] font-mono text-[#e7bd64] mb-1.5">
                          <span>TOPIC {t.order}</span>
                          <span>{t.turn_count} turns</span>
                        </div>
                        <div className="text-sm font-medium text-[#f5f4f7] truncate">
                          {t.label}
                        </div>
                        <div className="text-[11px] text-[#f5f4f7]/55 mt-1 truncate flex items-center gap-1">
                          <Lightbulb className="w-3 h-3 text-[#e7bd64]" />
                          Led by {initiator?.name.split(" ")[0] || "Speaker"}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {section === "overview" && (
            <OverviewTab
              meeting={meeting}
              selectedSpeakerId={selectedSpeakerId}
              selectedTopicId={selectedTopicId}
              onSelectSpeaker={onSelectSpeaker}
              onSelectTopic={onSelectTopic}
            />
          )}

          {section === "influence" && (
            <InfluenceGraphTab
              meeting={meeting}
              selectedSpeakerId={selectedSpeakerId}
              onSelectSpeaker={onSelectSpeaker}
              onUpdateIdeaStatus={onUpdateIdeaStatus}
            />
          )}

          {section === "conflicts" && (
            <ConflictsTab
              meeting={meeting}
              onResolveConflict={onResolveConflict}
            />
          )}

          {section === "topics" && (
            <TopicsTab
              meeting={meeting}
              onSelectTopic={(tid) => {
                onSelectTopic(tid);
                onChangeSection("overview");
              }}
            />
          )}

          {section === "history" && (
            <HistoryTab
              meetings={meetings}
              speakers={meeting.speakers}
              activeId={meeting.id}
              onActivate={onActivateMeeting}
              onCreate={onCreateMeeting}
              onDelete={onDeleteMeeting}
              onLoadDemo={onLoadDemo}
              onImport={onImportTranscript}
              onUploadAudio={onUploadAudio}
              onRenameSpeaker={onRenameSpeaker}
              onMergeSpeakers={onMergeSpeakers}
            />
          )}

          {section === "guide" && (
            <GuideTab
              onOpenDashboard={() => onChangeSection("home")}
              onOpenSpeakers={() => onChangeSection("history")}
            />
          )}
        </div>
      </div>
    </div>
  );
};
