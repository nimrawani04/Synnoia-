import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Copy,
  Crown,
  FileText,
  GitBranch,
  Lightbulb,
  MessageSquare,
  Sparkles,
  TrendingUp,
  Users,
} from "lucide-react";
import type { MeetingState } from "../types";
import { formatTime } from "../lib/format";

interface OverviewTabProps {
  meeting: MeetingState;
  selectedSpeakerId: string | null;
  selectedTopicId: string | null;
  onSelectSpeaker: (id: string | null) => void;
  onSelectTopic: (id: string | null) => void;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({
  meeting,
  selectedSpeakerId,
  selectedTopicId,
  onSelectSpeaker,
  onSelectTopic,
}) => {
  const [copiedSummary, setCopiedSummary] = useState(false);
  const spkMap = Object.fromEntries(meeting.speakers.map((s) => [s.id, s]));
  const topicMap = Object.fromEntries(meeting.topics.map((t) => [t.id, t]));
  const topInf = meeting.analytics.most_influential_speaker_id
    ? spkMap[meeting.analytics.most_influential_speaker_id]
    : null;
  const ideaChamp = meeting.analytics.idea_champion_speaker_id
    ? spkMap[meeting.analytics.idea_champion_speaker_id]
    : null;

  const filteredUtterances = meeting.utterances.filter((u) => {
    if (selectedSpeakerId && u.speaker_id !== selectedSpeakerId) return false;
    if (selectedTopicId && u.topic_id !== selectedTopicId) return false;
    return true;
  });

  const maxEnd = Math.max(
    1,
    ...meeting.utterances.map((u) => u.timestamp_s + u.duration_s)
  );

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="glass-panel rounded-2xl p-4 relative overflow-hidden">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span>Most Influential</span>
            <Crown className="w-4 h-4 text-amber-400" />
          </div>
          {topInf ? (
            <div className="flex items-center gap-2.5">
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0 shadow"
                style={{ backgroundColor: topInf.color }}
              >
                {topInf.initials}
              </div>
              <div className="min-w-0">
                <div className="font-bold text-sm text-white truncate">
                  {topInf.name}
                </div>
                <div className="text-xs text-amber-300 font-mono">
                  Score {topInf.influence_score}/100
                </div>
              </div>
            </div>
          ) : (
            <div className="text-sm text-slate-500">No speakers yet</div>
          )}
        </div>

        <div className="glass-panel rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span>Ideas Adopted</span>
            <Lightbulb className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-extrabold text-white">
            {meeting.analytics.adopted_ideas}
            <span className="text-sm font-medium text-slate-400">
              {" "}
              / {meeting.analytics.total_ideas}
            </span>
          </div>
          <div className="text-xs text-emerald-400 mt-0.5 truncate">
            {ideaChamp ? `Led by ${ideaChamp.name.split(" ")[0]}` : "Add proposals"}
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span>Conflicts Captured</span>
            <AlertTriangle className="w-4 h-4 text-rose-400" />
          </div>
          <div className="text-2xl font-extrabold text-white">
            {meeting.conflicts.length}
          </div>
          <div className="text-xs text-rose-300 mt-0.5">
            {meeting.analytics.open_conflicts} open ·{" "}
            {meeting.analytics.resolved_conflicts} resolved
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span>Topic Shifts</span>
            <GitBranch className="w-4 h-4 text-violet-400" />
          </div>
          <div className="text-2xl font-extrabold text-white">
            {meeting.analytics.topic_shifts}
          </div>
          <div className="text-xs text-violet-300 mt-0.5">
            Across {meeting.topics.length} agenda topics
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-4 col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
            <span>Speakers & Turns</span>
            <Users className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-2xl font-extrabold text-white">
            {meeting.analytics.total_speakers}
            <span className="text-sm font-medium text-slate-400">
              {" "}
              · {meeting.analytics.total_turns} turns
            </span>
          </div>
          <div className="text-xs text-blue-300 mt-0.5 font-mono">
            {formatTime(meeting.analytics.total_duration_s)} total speech
          </div>
        </div>
      </div>

      {/* Short Data-Driven Meeting Summary */}
      {meeting.analytics.summary?.short_summary && (
        <div className="glass-panel rounded-2xl p-5 border border-emerald-500/20">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <FileText className="w-4 h-4 text-emerald-400" />
              Short Meeting Summary (Auto-Generated)
            </h2>
            <button
              onClick={() => {
                const s = meeting.analytics.summary;
                const text = [
                  `Summary: ${s.short_summary}`,
                  s.top_influencer_summary ? `Top Influencer: ${s.top_influencer_summary}` : "",
                  s.key_decisions.length ? `Decisions:\n- ${s.key_decisions.join("\n- ")}` : "",
                  s.action_items.length ? `Action Items:\n- ${s.action_items.join("\n- ")}` : "",
                ]
                  .filter(Boolean)
                  .join("\n\n");
                navigator.clipboard?.writeText(text);
                setCopiedSummary(true);
                window.setTimeout(() => setCopiedSummary(false), 1800);
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 border border-slate-700 transition cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              {copiedSummary ? "Copied!" : "Copy Summary"}
            </button>
          </div>
          <p className="text-sm text-slate-200 leading-relaxed mb-4">
            {meeting.analytics.summary.short_summary}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="rounded-xl p-3 bg-slate-900/65 border border-slate-800">
              <div className="font-semibold text-emerald-300 mb-1.5 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Key Decisions ({meeting.analytics.summary.key_decisions.length})
              </div>
              {meeting.analytics.summary.key_decisions.length > 0 ? (
                <ul className="space-y-1 text-slate-300 list-disc list-inside">
                  {meeting.analytics.summary.key_decisions.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              ) : (
                <span className="text-slate-500">No finalized decisions yet.</span>
              )}
            </div>
            <div className="rounded-xl p-3 bg-slate-900/65 border border-slate-800">
              <div className="font-semibold text-rose-300 mb-1.5 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" />
                Open Conflicts ({meeting.analytics.summary.open_issues.length})
              </div>
              {meeting.analytics.summary.open_issues.length > 0 ? (
                <ul className="space-y-1 text-slate-300 list-disc list-inside">
                  {meeting.analytics.summary.open_issues.map((o, i) => (
                    <li key={i}>{o}</li>
                  ))}
                </ul>
              ) : (
                <span className="text-slate-500">All conflicts resolved.</span>
              )}
            </div>
            <div className="rounded-xl p-3 bg-slate-900/65 border border-slate-800">
              <div className="font-semibold text-blue-300 mb-1.5 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                Action Items ({meeting.analytics.summary.action_items.length})
              </div>
              {meeting.analytics.summary.action_items.length > 0 ? (
                <ul className="space-y-1 text-slate-300 list-disc list-inside">
                  {meeting.analytics.summary.action_items.map((a, i) => (
                    <li key={i}>{a}</li>
                  ))}
                </ul>
              ) : (
                <span className="text-slate-500">No action items detected yet.</span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Auto-generated Executive Insights */}
      {meeting.analytics.insights.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          {meeting.analytics.insights.slice(0, 4).map((ins, i) => {
            const spk = ins.speaker_id ? spkMap[ins.speaker_id] : null;
            return (
              <div
                key={i}
                className="glass-card rounded-xl p-3.5 flex flex-col gap-1.5 border-l-2"
                style={{ borderLeftColor: spk?.color || "#3B82F6" }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] uppercase tracking-wider font-semibold text-slate-400">
                    <Sparkles className="w-3 h-3 text-blue-400" />
                    {ins.kind.replace("_", " ")}
                  </span>
                  {ins.metric && (
                    <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-200">
                      {ins.metric}
                    </span>
                  )}
                </div>
                <div className="text-sm font-semibold text-white leading-snug">
                  {ins.title}
                </div>
                <div className="text-xs text-slate-400 leading-relaxed">
                  {ins.detail}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Multi-Speaker Swimlane Gantt Timeline */}
      {meeting.speakers.length > 0 && (
        <div className="glass-panel rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-blue-400" />
                Speaker Order & Topic Swimlane Timeline
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Every colored bar shows exactly when each of the{" "}
                {meeting.speakers.length} participants spoke, who spoke first,
                and where topics shifted or conflicts erupted.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {meeting.topics.map((t) => {
                const active = selectedTopicId === t.id;
                return (
                  <button
                    key={t.id}
                    onClick={() => onSelectTopic(t.id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer ${
                      active
                        ? "bg-white/15 text-white border-white/40"
                        : "bg-slate-900/60 text-slate-300 border-slate-700/60 hover:border-slate-500"
                    }`}
                  >
                    <span
                      className="inline-block w-2 h-2 rounded-full mr-1.5"
                      style={{ backgroundColor: t.color }}
                    />
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="overflow-x-auto custom-scrollbar pb-2">
            <div className="min-w-[760px] space-y-1.5">
              {/* Topic Header Band */}
              <div className="flex items-center mb-2">
                <div className="w-40 shrink-0 text-[11px] text-slate-500 font-mono">
                  AGENDA FLOW
                </div>
                <div className="flex-1 h-7 relative rounded-lg overflow-hidden bg-slate-900/70">
                  {meeting.topics.map((t) => {
                    const left = (t.start_timestamp_s / maxEnd) * 100;
                    const width = Math.max(
                      2,
                      ((t.end_timestamp_s - t.start_timestamp_s) / maxEnd) * 100
                    );
                    return (
                      <button
                        key={t.id}
                        onClick={() => onSelectTopic(t.id)}
                        title={`${t.label} (Turns #${t.start_seq}–#${t.end_seq})`}
                        className="absolute top-0 bottom-0 flex items-center justify-center px-1.5 text-[10px] font-semibold text-white truncate border-r border-slate-950/60 cursor-pointer hover:brightness-110 transition"
                        style={{
                          left: `${left}%`,
                          width: `${width}%`,
                          backgroundColor: `${t.color}CC`,
                          opacity:
                            selectedTopicId && selectedTopicId !== t.id ? 0.35 : 1,
                        }}
                      >
                        {t.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Speaker Swimlanes */}
              {[...meeting.speakers]
                .sort((a, b) => (a.first_seq || 999) - (b.first_seq || 999))
                .map((s) => {
                  const sUtts = meeting.utterances.filter(
                    (u) => u.speaker_id === s.id
                  );
                  const dimmed = selectedSpeakerId && selectedSpeakerId !== s.id;
                  return (
                    <div
                      key={s.id}
                      onClick={() => onSelectSpeaker(s.id)}
                      className={`flex items-center rounded-lg px-1 py-1 cursor-pointer transition hover:bg-slate-800/40 ${
                        dimmed ? "opacity-35" : ""
                      }`}
                    >
                      <div className="w-40 shrink-0 flex items-center gap-2 pr-2">
                        <span
                          className="w-6 h-6 rounded-full text-[10px] font-bold text-white flex items-center justify-center shrink-0"
                          style={{ backgroundColor: s.color }}
                        >
                          {s.initials}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-100 truncate">
                            {s.name.split(" ")[0]}
                            {s.first_seq ? (
                              <span className="ml-1 text-[10px] text-slate-500 font-mono">
                                1st:#{s.first_seq}
                              </span>
                            ) : null}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">
                            Inf {s.influence_score.toFixed(0)} · {s.turn_count}t
                          </div>
                        </div>
                      </div>

                      <div className="flex-1 h-7 relative rounded bg-slate-900/60 overflow-hidden">
                        {/* Subtle topic divider lines */}
                        {meeting.topics.slice(1).map((t) => (
                          <div
                            key={t.id}
                            className="absolute top-0 bottom-0 w-px bg-slate-700/60"
                            style={{
                              left: `${(t.start_timestamp_s / maxEnd) * 100}%`,
                            }}
                          />
                        ))}

                        {sUtts.map((u) => {
                          const left = (u.timestamp_s / maxEnd) * 100;
                          const width = Math.max(
                            1.1,
                            (u.duration_s / maxEnd) * 100
                          );
                          const hasConflict = u.conflict_ids.length > 0;
                          const topicDimmed =
                            selectedTopicId && selectedTopicId !== u.topic_id;
                          return (
                            <div
                              key={u.id}
                              title={`#${u.seq} [${formatTime(u.timestamp_s)}] ${s.name}: ${u.text}`}
                              className={`absolute top-1 bottom-1 rounded-sm flex items-center justify-center text-[9px] font-bold text-white transition ${
                                hasConflict ? "ring-2 ring-rose-400" : ""
                              } ${topicDimmed ? "opacity-25" : ""}`}
                              style={{
                                left: `${left}%`,
                                width: `${width}%`,
                                backgroundColor: s.color,
                              }}
                            >
                              {width > 2.2 ? u.seq : ""}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* Exact Chronological Speaking Order Feed */}
      <div className="glass-panel rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-emerald-400" />
              Chronological Transcript & Attribution
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Showing {filteredUtterances.length} of {meeting.utterances.length}{" "}
              turns in exact order spoken.
              {selectedSpeakerId && spkMap[selectedSpeakerId]
                ? ` Filtered by ${spkMap[selectedSpeakerId].name}.`
                : ""}
              {selectedTopicId && topicMap[selectedTopicId]
                ? ` Topic: ${topicMap[selectedTopicId].label}.`
                : ""}
            </p>
          </div>
          {(selectedSpeakerId || selectedTopicId) && (
            <button
              onClick={() => {
                if (selectedSpeakerId) onSelectSpeaker(null);
                if (selectedTopicId) onSelectTopic(null);
              }}
              className="text-xs px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition cursor-pointer"
            >
              Clear filters
            </button>
          )}
        </div>

        {filteredUtterances.length === 0 ? (
          <div className="text-center py-12 text-slate-500 text-sm">
            No turns yet. Click <strong>Play Live 10-Speaker Demo</strong> or{" "}
            <strong>Add Turn</strong> to begin capturing.
          </div>
        ) : (
          <div className="space-y-2.5 max-h-[620px] overflow-y-auto custom-scrollbar pr-1">
            {filteredUtterances.map((u) => {
              const spk = spkMap[u.speaker_id];
              const topic = topicMap[u.topic_id];
              const infBy = u.influenced_by_speaker_id
                ? spkMap[u.influenced_by_speaker_id]
                : null;
              const isFirstForSpeaker = spk && spk.first_seq === u.seq;

              return (
                <React.Fragment key={u.id}>
                  {u.is_topic_shift && topic && (
                    <div className="flex items-center gap-3 py-2">
                      <div className="h-px flex-1 bg-slate-700/70" />
                      <span
                        className="px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider text-white shadow"
                        style={{ backgroundColor: `${topic.color}CC` }}
                      >
                        Topic Shift → {topic.label} (led by{" "}
                        {spk?.name.split(" ")[0]})
                      </span>
                      <div className="h-px flex-1 bg-slate-700/70" />
                    </div>
                  )}

                  <div
                    className={`rounded-xl p-3.5 bg-slate-900/65 border transition hover:border-slate-600/70 ${
                      u.conflict_ids.length > 0
                        ? "border-rose-500/45 bg-rose-950/15"
                        : "border-slate-800/80"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {/* Sequence number + speaker avatar */}
                      <div className="flex flex-col items-center gap-1 shrink-0">
                        <span className="text-[10px] font-mono text-slate-400 bg-slate-800 px-1.5 py-0.5 rounded">
                          #{u.seq}
                        </span>
                        <button
                          onClick={() => onSelectSpeaker(u.speaker_id)}
                          className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold text-white shadow cursor-pointer hover:scale-105 transition"
                          style={{ backgroundColor: spk?.color || "#64748B" }}
                          title={spk?.name}
                        >
                          {spk?.initials || "?"}
                        </button>
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mb-1">
                          <span
                            className="font-bold text-sm"
                            style={{ color: spk?.color || "#E2E8F0" }}
                          >
                            {spk?.name || u.speaker_id}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {spk?.role}
                          </span>
                          <span className="text-[11px] font-mono text-slate-500">
                            {formatTime(u.timestamp_s)} ({u.duration_s}s)
                          </span>
                          {isFirstForSpeaker && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-300 border border-blue-500/30 font-medium">
                              First time speaking
                            </span>
                          )}
                          {topic && (
                            <span
                              className="text-[10px] px-1.5 py-0.5 rounded border font-medium"
                              style={{
                                color: topic.color,
                                borderColor: `${topic.color}44`,
                                backgroundColor: `${topic.color}18`,
                              }}
                            >
                              {topic.label}
                            </span>
                          )}
                        </div>

                        <p className="text-sm text-slate-200 leading-relaxed">
                          {u.text}
                        </p>

                        <div className="flex flex-wrap items-center gap-1.5 mt-2">
                          {u.tags.map((tag) => (
                            <span
                              key={tag}
                              className={`text-[10px] px-2 py-0.5 rounded-full font-medium border ${
                                tag === "Conflict"
                                  ? "bg-rose-500/15 text-rose-300 border-rose-500/30"
                                  : tag === "Adoption" || tag === "Decision"
                                    ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                                    : tag === "Topic Shift"
                                      ? "bg-violet-500/15 text-violet-300 border-violet-500/30"
                                      : tag === "New Idea"
                                        ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                                        : "bg-slate-800 text-slate-300 border-slate-700"
                              }`}
                            >
                              {tag}
                            </span>
                          ))}

                          {infBy && (
                            <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/25">
                              <ArrowRight className="w-3 h-3" />
                              Influenced by{" "}
                              <strong style={{ color: infBy.color }}>
                                {infBy.name.split(" ")[0]}
                              </strong>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </React.Fragment>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
