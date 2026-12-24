import React, { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowRight, CheckCircle2, Crown, GitMerge, Network } from "lucide-react";
import type { IdeaStatus, MeetingState } from "../types";
import { edgeKindColor, edgeKindLabel, ideaStatusStyle } from "../lib/format";

interface InfluenceGraphTabProps {
  meeting: MeetingState;
  selectedSpeakerId: string | null;
  onSelectSpeaker: (id: string | null) => void;
  onUpdateIdeaStatus: (ideaId: string, status: IdeaStatus) => Promise<void>;
}

const EDGE_FILTERS = [
  { key: "all", label: "All Links" },
  { key: "adopts", label: "Adopted" },
  { key: "builds_on", label: "Built On" },
  { key: "supports", label: "Supported" },
  { key: "challenges", label: "Challenged" },
  { key: "redirects_topic", label: "Topic Shift" },
];

export const InfluenceGraphTab: React.FC<InfluenceGraphTabProps> = ({
  meeting,
  selectedSpeakerId,
  onSelectSpeaker,
  onUpdateIdeaStatus,
}) => {
  const [edgeFilter, setEdgeFilter] = useState<string>("all");
  const spkMap = Object.fromEntries(meeting.speakers.map((s) => [s.id, s]));
  const topicMap = Object.fromEntries(meeting.topics.map((t) => [t.id, t]));
  const ideaMap = Object.fromEntries(meeting.ideas.map((i) => [i.id, i]));

  // Compute dual-ring radial layout so up to 20+ speakers stay clearly separated
  const width = 820;
  const height = 560;
  const cx = width / 2;
  const cy = height / 2;

  const nodes = useMemo(() => {
    const sorted = [...meeting.speakers].sort(
      (a, b) => b.influence_score - a.influence_score
    );
    const useDualRing = sorted.length > 12;
    return sorted.map((s, idx) => {
      if (idx === 0 && sorted.length > 2) {
        return { speaker: s, x: cx, y: cy, r: 28 };
      }
      if (useDualRing) {
        const innerCount = Math.min(7, sorted.length - 1);
        if (idx <= innerCount) {
          const angle = ((idx - 1) / innerCount) * Math.PI * 2 - Math.PI / 2;
          return {
            speaker: s,
            x: cx + Math.cos(angle) * 165,
            y: cy + Math.sin(angle) * 125,
            r: 17 + (s.influence_score / 100) * 10,
          };
        }
        const outerCount = Math.max(1, sorted.length - 1 - innerCount);
        const outerIdx = idx - 1 - innerCount;
        const angle = (outerIdx / outerCount) * Math.PI * 2 - Math.PI / 2 + 0.18;
        return {
          speaker: s,
          x: cx + Math.cos(angle) * 330,
          y: cy + Math.sin(angle) * 225,
          r: 15 + (s.influence_score / 100) * 9,
        };
      }
      const ringCount = sorted.length > 2 ? sorted.length - 1 : sorted.length;
      const ringIdx = sorted.length > 2 ? idx - 1 : idx;
      const angle = (ringIdx / Math.max(1, ringCount)) * Math.PI * 2 - Math.PI / 2;
      const nodeR = 17 + (s.influence_score / 100) * 13;
      return {
        speaker: s,
        x: cx + Math.cos(angle) * 270,
        y: cy + Math.sin(angle) * 190,
        r: nodeR,
      };
    });
  }, [meeting.speakers]);

  const nodeMap = Object.fromEntries(nodes.map((n) => [n.speaker.id, n]));

  const visibleEdges = meeting.influence_edges.filter((e) => {
    if (edgeFilter !== "all" && e.kind !== edgeFilter) return false;
    if (
      selectedSpeakerId &&
      e.source_speaker_id !== selectedSpeakerId &&
      e.target_speaker_id !== selectedSpeakerId
    ) {
      return false;
    }
    return true;
  });

  const leaderboardData = useMemo(() => {
    return [...meeting.speakers]
      .sort((a, b) => b.influence_score - a.influence_score)
      .map((s) => ({
        name: s.name.split(" ")[0],
        fullName: s.name,
        color: s.color,
        "Ideas Adopted": s.ideas_adopted * 24,
        "Built Upon": s.built_upon_count * 12,
        "Support Received": Math.round(s.support_received * 7.5),
        "Topic Shifts": s.topic_shifts_led * 9,
        score: s.influence_score,
      }));
  }, [meeting.speakers]);

  const activeSpeaker = selectedSpeakerId ? spkMap[selectedSpeakerId] : null;

  return (
    <div className="space-y-6">
      {/* Interactive Directed Influence Network */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="glass-panel rounded-2xl p-5 xl:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Network className="w-4 h-4 text-cyan-400" />
                Directed Influence Network Graph
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Arrows point from the speaker whose idea/point had impact → the
                speaker influenced. Click any person to isolate their links.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {EDGE_FILTERS.map((f) => (
                <button
                  key={f.key}
                  onClick={() => setEdgeFilter(f.key)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition cursor-pointer ${
                    edgeFilter === f.key
                      ? "bg-blue-500/20 text-blue-200 border-blue-400/50"
                      : "bg-slate-900/60 text-slate-400 border-slate-700/60 hover:text-slate-200"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl bg-slate-950/70 border border-slate-800/80 overflow-hidden">
            <svg
              viewBox={`0 0 ${width} ${height}`}
              className="w-full h-auto max-h-[470px]"
            >
              <defs>
                {["adopts", "builds_on", "supports", "challenges", "redirects_topic"].map(
                  (kind) => (
                    <marker
                      key={kind}
                      id={`arrow-${kind}`}
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="5.5"
                      markerHeight="5.5"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 0 L 10 5 L 0 10 z" fill={edgeKindColor(kind)} />
                    </marker>
                  )
                )}
              </defs>

              {/* Subtle radial guide rings */}
              <ellipse
                cx={cx}
                cy={cy}
                rx={165}
                ry={125}
                fill="none"
                stroke="rgba(148,163,184,0.08)"
                strokeDasharray="4 6"
              />
              <ellipse
                cx={cx}
                cy={cy}
                rx={330}
                ry={225}
                fill="none"
                stroke="rgba(148,163,184,0.06)"
                strokeDasharray="4 6"
              />

              {/* Curved Directed Edges */}
              {visibleEdges.map((e, i) => {
                const src = nodeMap[e.source_speaker_id];
                const dst = nodeMap[e.target_speaker_id];
                if (!src || !dst) return null;

                const dx = dst.x - src.x;
                const dy = dst.y - src.y;
                const dist = Math.hypot(dx, dy) || 1;
                const nx = -dy / dist;
                const ny = dx / dist;
                const curve = (i % 2 === 0 ? 1 : -1) * 20;
                const midX = (src.x + dst.x) / 2 + nx * curve;
                const midY = (src.y + dst.y) / 2 + ny * curve;

                const endX = dst.x - (dx / dist) * (dst.r + 4);
                const endY = dst.y - (dy / dist) * (dst.r + 4);
                const startX = src.x + (dx / dist) * src.r;
                const startY = src.y + (dy / dist) * src.r;

                const strokeColor = edgeKindColor(e.kind);
                const strokeWidth = Math.min(4.8, 1.3 + e.weight * 0.7);

                return (
                  <g key={e.id}>
                    <path
                      d={`M ${startX} ${startY} Q ${midX} ${midY} ${endX} ${endY}`}
                      fill="none"
                      stroke={strokeColor}
                      strokeOpacity={selectedSpeakerId ? 0.85 : 0.55}
                      strokeWidth={strokeWidth}
                      markerEnd={`url(#arrow-${e.kind})`}
                      strokeDasharray={
                        e.kind === "challenges" ? "5 4" : undefined
                      }
                    >
                      <title>
                        {`${src.speaker.name} → ${dst.speaker.name} (${edgeKindLabel(e.kind)}): ${e.label}`}
                      </title>
                    </path>
                  </g>
                );
              })}

              {/* Speaker Nodes */}
              {nodes.map(({ speaker: s, x, y, r }) => {
                const isSelected = selectedSpeakerId === s.id;
                const dimmed = selectedSpeakerId && !isSelected &&
                  !visibleEdges.some(
                    (e) =>
                      e.source_speaker_id === s.id ||
                      e.target_speaker_id === s.id
                  );

                return (
                  <g
                    key={s.id}
                    transform={`translate(${x}, ${y})`}
                    className="cursor-pointer transition-opacity"
                    style={{ opacity: dimmed ? 0.25 : 1 }}
                    onClick={() => onSelectSpeaker(s.id)}
                  >
                    {isSelected && (
                      <circle
                        r={r + 8}
                        fill="none"
                        stroke={s.color}
                        strokeWidth={2.5}
                        strokeOpacity={0.75}
                      />
                    )}
                    {s.influence_rank === 1 && (
                      <circle
                        r={r + 5}
                        fill="none"
                        stroke="#FBBF24"
                        strokeWidth={2}
                        strokeDasharray="3 3"
                      />
                    )}
                    <circle
                      r={r}
                      fill={s.color}
                      stroke="#0F172A"
                      strokeWidth={2.5}
                    />
                    <text
                      textAnchor="middle"
                      dy="4"
                      fill="#FFFFFF"
                      fontSize={r > 26 ? 13 : 11}
                      fontWeight={700}
                    >
                      {s.initials}
                    </text>
                    <rect
                      x={-36}
                      y={r + 5}
                      width={72}
                      height={18}
                      rx={6}
                      fill="rgba(2,6,23,0.85)"
                    />
                    <text
                      textAnchor="middle"
                      y={r + 17}
                      fill="#E2E8F0"
                      fontSize={10.5}
                      fontWeight={600}
                    >
                      {s.name.split(" ")[0]} ({s.influence_score.toFixed(0)})
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="flex flex-wrap items-center gap-4 mt-3 text-[11px] text-slate-400">
            {EDGE_FILTERS.slice(1).map((f) => (
              <span key={f.key} className="inline-flex items-center gap-1.5">
                <span
                  className="w-3 h-1 rounded-full"
                  style={{ backgroundColor: edgeKindColor(f.key) }}
                />
                {f.label}
              </span>
            ))}
          </div>
        </div>

        {/* Selected Speaker Ego-Network Inspector */}
        <div className="glass-panel rounded-2xl p-5 flex flex-col">
          <h3 className="text-base font-bold text-white flex items-center gap-2 mb-3">
            <Crown className="w-4 h-4 text-amber-400" />
            {activeSpeaker
              ? `${activeSpeaker.name}'s Impact`
              : "Top Influencers Breakdown"}
          </h3>

          {activeSpeaker ? (
            <div className="space-y-4 flex-1">
              <div className="flex items-center gap-3 p-3 rounded-xl bg-slate-900/70 border border-slate-800">
                <div
                  className="w-11 h-11 rounded-full flex items-center justify-center font-bold text-white"
                  style={{ backgroundColor: activeSpeaker.color }}
                >
                  {activeSpeaker.initials}
                </div>
                <div>
                  <div className="font-bold text-white">{activeSpeaker.name}</div>
                  <div className="text-xs text-slate-400">
                    {activeSpeaker.role} · Rank #{activeSpeaker.influence_rank}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-center">
                <div className="rounded-lg bg-slate-900/60 p-2.5">
                  <div className="text-lg font-extrabold text-amber-300">
                    {activeSpeaker.influence_score}
                  </div>
                  <div className="text-[10px] text-slate-400">Influence /100</div>
                </div>
                <div className="rounded-lg bg-slate-900/60 p-2.5">
                  <div className="text-lg font-extrabold text-emerald-300">
                    {activeSpeaker.ideas_adopted}/{activeSpeaker.ideas_proposed}
                  </div>
                  <div className="text-[10px] text-slate-400">Ideas Adopted</div>
                </div>
                <div className="rounded-lg bg-slate-900/60 p-2.5">
                  <div className="text-lg font-extrabold text-blue-300">
                    {activeSpeaker.built_upon_count}
                  </div>
                  <div className="text-[10px] text-slate-400">Built Upon</div>
                </div>
                <div className="rounded-lg bg-slate-900/60 p-2.5">
                  <div className="text-lg font-extrabold text-violet-300">
                    {activeSpeaker.topic_shifts_led}
                  </div>
                  <div className="text-[10px] text-slate-400">Topic Shifts</div>
                </div>
              </div>

              <div className="space-y-1.5 max-h-[220px] overflow-y-auto custom-scrollbar pr-1">
                <div className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">
                  Connected Influence Links
                </div>
                {visibleEdges.map((e) => {
                  const s = spkMap[e.source_speaker_id];
                  const t = spkMap[e.target_speaker_id];
                  return (
                    <div
                      key={e.id}
                      className="text-xs rounded-lg p-2 bg-slate-900/60 border border-slate-800"
                    >
                      <div className="flex items-center gap-1.5 font-medium text-slate-200">
                        <span style={{ color: s?.color }}>
                          {s?.name.split(" ")[0]}
                        </span>
                        <ArrowRight className="w-3 h-3 text-slate-500" />
                        <span style={{ color: t?.color }}>
                          {t?.name.split(" ")[0]}
                        </span>
                        <span
                          className="ml-auto text-[10px] px-1.5 py-0.5 rounded"
                          style={{
                            color: edgeKindColor(e.kind),
                            backgroundColor: `${edgeKindColor(e.kind)}18`,
                          }}
                        >
                          {edgeKindLabel(e.kind)}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {e.label}
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                onClick={() => onSelectSpeaker(null)}
                className="w-full py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 transition cursor-pointer"
              >
                Show All {meeting.speakers.length} Speakers
              </button>
            </div>
          ) : (
            <div className="space-y-2 max-h-[430px] overflow-y-auto custom-scrollbar pr-1">
              {[...meeting.speakers]
                .sort((a, b) => a.influence_rank - b.influence_rank)
                .map((s) => (
                  <button
                    key={s.id}
                    onClick={() => onSelectSpeaker(s.id)}
                    className="w-full flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-900/60 hover:bg-slate-800/70 border border-slate-800/70 transition text-left cursor-pointer"
                  >
                    <span className="text-xs font-mono text-slate-500 w-5">
                      #{s.influence_rank}
                    </span>
                    <span
                      className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white shrink-0"
                      style={{ backgroundColor: s.color }}
                    >
                      {s.initials}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-semibold text-white truncate">
                        {s.name}
                      </div>
                      <div className="h-1.5 w-full bg-slate-800 rounded-full mt-1 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${s.influence_score}%`,
                            backgroundColor: s.color,
                          }}
                        />
                      </div>
                    </div>
                    <span className="text-xs font-mono font-bold text-slate-200">
                      {s.influence_score.toFixed(0)}
                    </span>
                  </button>
                ))}
            </div>
          )}
        </div>
      </div>

      {/* Influence Score Breakdown Chart */}
      <div className="glass-panel rounded-2xl p-5">
        <h3 className="text-base font-bold text-white mb-1">
          Influence Score Decomposition (All Speakers)
        </h3>
        <p className="text-xs text-slate-400 mb-4">
          How each speaker earned their influence: adopted ideas, points built
          upon by others, peer support, and topic shifts led.
        </p>
        <div className="h-[300px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={leaderboardData} margin={{ top: 10, right: 20, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
              <XAxis dataKey="name" stroke="#94A3B8" fontSize={12} />
              <YAxis stroke="#94A3B8" fontSize={12} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#0F172A",
                  border: "1px solid rgba(148,163,184,0.25)",
                  borderRadius: "10px",
                  fontSize: "12px",
                }}
              />
              <Legend wrapperStyle={{ fontSize: "12px" }} />
              <Bar dataKey="Ideas Adopted" stackId="a" fill="#10B981" radius={[0, 0, 0, 0]} />
              <Bar dataKey="Built Upon" stackId="a" fill="#3B82F6" />
              <Bar dataKey="Support Received" stackId="a" fill="#06B6D4" />
              <Bar dataKey="Topic Shifts" stackId="a" fill="#F59E0B" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Idea Lineage / Whose Idea Worked Out */}
      <div className="glass-panel rounded-2xl p-5">
        <h3 className="text-base font-bold text-white flex items-center gap-2 mb-1">
          <GitMerge className="w-4 h-4 text-emerald-400" />
          Idea Lineage & Outcomes ("Whose Idea Worked Out?")
        </h3>
        <p className="text-xs text-slate-400 mb-4">
          Tracks who originated every idea first, how others refined or built
          upon it, and which ideas became official decisions.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {meeting.ideas.map((idea) => {
            const origin = spkMap[idea.originator_id];
            const topic = topicMap[idea.topic_id];
            const parent = idea.parent_idea_id
              ? ideaMap[idea.parent_idea_id]
              : null;
            const parentOrigin = parent ? spkMap[parent.originator_id] : null;

            return (
              <div
                key={idea.id}
                className="rounded-xl p-4 bg-slate-900/65 border border-slate-800/80 flex flex-col gap-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-7 h-7 rounded-full text-[10px] font-bold text-white flex items-center justify-center shrink-0"
                      style={{ backgroundColor: origin?.color || "#64748B" }}
                    >
                      {origin?.initials || "?"}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white truncate">
                        {idea.title}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        First by{" "}
                        <strong style={{ color: origin?.color }}>
                          {origin?.name}
                        </strong>{" "}
                        at turn #{idea.first_seq}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full border font-semibold uppercase shrink-0 ${ideaStatusStyle(
                      idea.status
                    )}`}
                  >
                    {idea.status}
                  </span>
                </div>

                {parent && (
                  <div className="text-[11px] text-violet-300 bg-violet-500/10 border border-violet-500/20 rounded-lg px-2.5 py-1.5">
                    Evolved from <strong>{parentOrigin?.name.split(" ")[0]}'s</strong>{" "}
                    idea: <em>"{parent.title}"</em>
                  </div>
                )}

                <p className="text-xs text-slate-300 leading-relaxed">
                  {idea.summary}
                </p>

                {idea.outcome_note && (
                  <div className="flex items-center gap-1.5 text-[11px] text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>{idea.outcome_note}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 mt-auto border-t border-slate-800/70">
                  <div className="flex items-center gap-1">
                    {topic && (
                      <span
                        className="text-[10px] px-1.5 py-0.5 rounded mr-1"
                        style={{
                          color: topic.color,
                          backgroundColor: `${topic.color}18`,
                        }}
                      >
                        {topic.label}
                      </span>
                    )}
                    <div className="flex -space-x-1.5">
                      {idea.supporter_ids.map((sid) => {
                        const s = spkMap[sid];
                        if (!s) return null;
                        return (
                          <span
                            key={sid}
                            title={`Supported by ${s.name}`}
                            className="w-5 h-5 rounded-full text-[9px] font-bold text-white flex items-center justify-center ring-2 ring-slate-900"
                            style={{ backgroundColor: s.color }}
                          >
                            {s.initials}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex gap-1">
                    {idea.status !== "adopted" && (
                      <button
                        onClick={() => onUpdateIdeaStatus(idea.id, "adopted")}
                        className="text-[10px] px-2 py-1 rounded bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 transition cursor-pointer"
                      >
                        Mark Adopted
                      </button>
                    )}
                    {idea.status !== "superseded" && idea.status !== "adopted" && (
                      <button
                        onClick={() => onUpdateIdeaStatus(idea.id, "superseded")}
                        className="text-[10px] px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
                      >
                        Supersede
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Simple Speaker Weight Bar using Recharts Cells */}
      <div className="glass-panel rounded-2xl p-5">
        <h3 className="text-base font-bold text-white mb-3">
          Normalized Overall Influence Ranking
        </h3>
        <div className="h-[360px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={leaderboardData}
              layout="vertical"
              margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
              <XAxis type="number" domain={[0, 100]} stroke="#94A3B8" fontSize={11} />
              <YAxis type="category" dataKey="name" stroke="#E2E8F0" fontSize={11} width={76} interval={0} />
              <Tooltip
                contentStyle={{
                  backgroundColor: "#0F172A",
                  border: "1px solid rgba(148,163,184,0.25)",
                  borderRadius: "10px",
                  fontSize: "12px",
                }}
              />
              <Bar dataKey="score" name="Influence Score" radius={[0, 6, 6, 0]}>
                {leaderboardData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
