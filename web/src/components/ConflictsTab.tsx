import React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, CheckCircle2, Handshake, Swords } from "lucide-react";
import type { ConflictStatus, MeetingState } from "../types";

interface ConflictsTabProps {
  meeting: MeetingState;
  onResolveConflict: (id: string, status: ConflictStatus) => Promise<void>;
}

export const ConflictsTab: React.FC<ConflictsTabProps> = ({
  meeting,
  onResolveConflict,
}) => {
  const spkMap = Object.fromEntries(meeting.speakers.map((s) => [s.id, s]));
  const uttMap = Object.fromEntries(meeting.utterances.map((u) => [u.id, u]));
  const topicMap = Object.fromEntries(meeting.topics.map((t) => [t.id, t]));

  const statusData = [
    {
      name: "Resolved",
      value: meeting.conflicts.filter((c) => c.status === "resolved").length,
      color: "#10B981",
    },
    {
      name: "Compromise",
      value: meeting.conflicts.filter((c) => c.status === "compromise").length,
      color: "#F59E0B",
    },
    {
      name: "Open",
      value: meeting.conflicts.filter((c) => c.status === "open").length,
      color: "#F43F5E",
    },
  ].filter((d) => d.value > 0);

  const pairData = meeting.analytics.conflict_pairs.map((p) => ({
    pair: `${p.speakerA} vs ${p.speakerB}`,
    count: p.count,
  }));

  return (
    <div className="space-y-6">
      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="glass-panel rounded-2xl p-5">
          <h3 className="text-base font-bold text-white mb-1">
            Conflict Resolution Breakdown
          </h3>
          <p className="text-xs text-slate-400 mb-3">
            Track whether disagreements were resolved, turned into compromise,
            or remain open.
          </p>
          <div className="h-[220px] flex items-center justify-center">
            {statusData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={4}
                  >
                    {statusData.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0F172A",
                      border: "1px solid rgba(148,163,184,0.25)",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="text-sm text-slate-500">No conflicts yet</div>
            )}
          </div>
          <div className="flex justify-center gap-4 text-xs mt-1">
            {statusData.map((d) => (
              <span key={d.name} className="inline-flex items-center gap-1.5 text-slate-300">
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: d.color }}
                />
                {d.name}: <strong>{d.value}</strong>
              </span>
            ))}
          </div>
        </div>

        <div className="glass-panel rounded-2xl p-5">
          <h3 className="text-base font-bold text-white mb-1">
            Disagreement Frequency by Speaker Pair
          </h3>
          <p className="text-xs text-slate-400 mb-3">
            Highlights which two participants clashed most often across topics.
          </p>
          <div className="h-[240px]">
            {pairData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={pairData} margin={{ top: 10, right: 20, left: 0, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                  <XAxis dataKey="pair" stroke="#94A3B8" fontSize={11} />
                  <YAxis allowDecimals={false} stroke="#94A3B8" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "#0F172A",
                      border: "1px solid rgba(148,163,184,0.25)",
                      borderRadius: "10px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="count" name="Conflicts" fill="#F43F5E" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-500">
                No speaker pair clashes detected
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Conflict Side-by-Side Cards */}
      <div className="space-y-4">
        {meeting.conflicts.length === 0 ? (
          <div className="glass-panel rounded-2xl p-12 text-center text-slate-500 text-sm">
            No conflicts captured in this meeting yet.
          </div>
        ) : (
          meeting.conflicts.map((c) => {
            const spkA = spkMap[c.speaker_a_id];
            const spkB = spkMap[c.speaker_b_id];
            const uttA = uttMap[c.utterance_a_id];
            const uttB = uttMap[c.utterance_b_id];
            const topic = topicMap[c.topic_id];
            const resolver = c.resolved_by_speaker_id
              ? spkMap[c.resolved_by_speaker_id]
              : null;

            return (
              <div
                key={c.id}
                className="glass-panel rounded-2xl p-5 border-l-4"
                style={{
                  borderLeftColor:
                    c.status === "open"
                      ? "#F43F5E"
                      : c.status === "compromise"
                        ? "#F59E0B"
                        : "#10B981",
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Swords className="w-4 h-4 text-rose-400" />
                    <h4 className="text-base font-bold text-white">{c.title}</h4>
                    {topic && (
                      <span
                        className="text-[11px] px-2 py-0.5 rounded-full"
                        style={{
                          color: topic.color,
                          backgroundColor: `${topic.color}20`,
                        }}
                      >
                        {topic.label}
                      </span>
                    )}
                    <span
                      className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full border ${
                        c.severity === "high"
                          ? "bg-rose-500/20 text-rose-300 border-rose-500/35"
                          : "bg-amber-500/20 text-amber-300 border-amber-500/35"
                      }`}
                    >
                      {c.severity} severity
                    </span>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full border capitalize ${
                      c.status === "open"
                        ? "bg-rose-500/15 text-rose-300 border-rose-500/30"
                        : c.status === "compromise"
                          ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                          : "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                    }`}
                  >
                    {c.status === "open" ? (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    ) : c.status === "compromise" ? (
                      <Handshake className="w-3.5 h-3.5" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    {c.status}
                  </span>
                </div>

                {/* Side by side statements */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
                  <div className="rounded-xl p-3.5 bg-slate-900/70 border border-slate-800">
                    <div className="flex items-center gap-2 mb-1.5">
                      <span
                        className="w-6 h-6 rounded-full text-[10px] font-bold text-white flex items-center justify-center"
                        style={{ backgroundColor: spkA?.color || "#64748B" }}
                      >
                        {spkA?.initials || "?"}
                      </span>
                      <span
                        className="text-xs font-bold"
                        style={{ color: spkA?.color }}
                      >
                        {spkA?.name}
                      </span>
                      <span className="text-[10px] font-mono text-slate-500 ml-auto">
                        Turn #{uttA?.seq}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 italic leading-relaxed">
                      "{uttA?.text || c.summary}"
                    </p>
                  </div>

                  <div className="rounded-xl p-3.5 bg-slate-900/70 border border-slate-800">
                    <div className="flex items-center gap-2 mb-1.5">
                      <span
                        className="w-6 h-6 rounded-full text-[10px] font-bold text-white flex items-center justify-center"
                        style={{ backgroundColor: spkB?.color || "#64748B" }}
                      >
                        {spkB?.initials || "?"}
                      </span>
                      <span
                        className="text-xs font-bold"
                        style={{ color: spkB?.color }}
                      >
                        {spkB?.name}
                      </span>
                      <span className="text-[10px] font-mono text-slate-500 ml-auto">
                        Turn #{uttB?.seq}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 italic leading-relaxed">
                      "{uttB?.text || c.summary}"
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/70">
                  <div className="text-xs text-slate-300">
                    {c.resolution_note ? (
                      <>
                        <span className="text-slate-500">Outcome: </span>
                        {c.resolution_note}
                        {resolver && (
                          <span
                            className="ml-1 font-semibold"
                            style={{ color: resolver.color }}
                          >
                            (Brokered by {resolver.name.split(" ")[0]})
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-slate-500">
                        No resolution note recorded yet.
                      </span>
                    )}
                  </div>

                  <div className="flex gap-1.5">
                    {c.status !== "resolved" && (
                      <button
                        onClick={() => onResolveConflict(c.id, "resolved")}
                        className="text-xs px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 transition cursor-pointer"
                      >
                        Mark Resolved
                      </button>
                    )}
                    {c.status !== "compromise" && (
                      <button
                        onClick={() => onResolveConflict(c.id, "compromise")}
                        className="text-xs px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 transition cursor-pointer"
                      >
                        Compromise
                      </button>
                    )}
                    {c.status !== "open" && (
                      <button
                        onClick={() => onResolveConflict(c.id, "open")}
                        className="text-xs px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
                      >
                        Reopen
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
