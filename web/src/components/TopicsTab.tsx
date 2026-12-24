import React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import { ArrowRight, GitBranch, Mic2, Sparkles } from "lucide-react";
import type { MeetingState } from "../types";
import { formatTime } from "../lib/format";

interface TopicsTabProps {
  meeting: MeetingState;
  onSelectTopic: (id: string) => void;
}

export const TopicsTab: React.FC<TopicsTabProps> = ({
  meeting,
  onSelectTopic,
}) => {
  const spkMap = Object.fromEntries(meeting.speakers.map((s) => [s.id, s]));

  const participationData = meeting.analytics.topic_participation;
  const scatterData = meeting.analytics.speaking_vs_influence.map((item) => ({
    x: item.speakingShare,
    y: item.influenceScore,
    z: Math.max(100, item.turns * 80),
    name: item.fullName,
    shortName: item.name,
    color: item.color,
    turns: item.turns,
    adopted: item.ideasAdopted,
  }));

  return (
    <div className="space-y-6">
      {/* Visual Topic Shift Flow */}
      <div className="glass-panel rounded-2xl p-5">
        <h2 className="text-base font-bold text-white flex items-center gap-2 mb-1">
          <GitBranch className="w-4 h-4 text-violet-400" />
          How Topics Changed During the Meeting
        </h2>
        <p className="text-xs text-slate-400 mb-4">
          Chronological agenda flow showing who initiated each topic shift, when
          it happened, and how many speakers participated.
        </p>

        {meeting.topics.length === 0 ? (
          <div className="text-sm text-slate-500 py-8 text-center">
            No topics detected yet.
          </div>
        ) : (
          <div className="flex flex-col lg:flex-row items-stretch gap-3 overflow-x-auto custom-scrollbar pb-2">
            {meeting.topics.map((t, idx) => {
              const driver = spkMap[t.initiated_by_speaker_id];
              const duration = Math.max(0, t.end_timestamp_s - t.start_timestamp_s);
              return (
                <React.Fragment key={t.id}>
                  <button
                    onClick={() => onSelectTopic(t.id)}
                    className="flex-1 min-w-[200px] text-left rounded-xl p-4 bg-slate-900/70 border border-slate-800 hover:border-slate-500 transition flex flex-col gap-2 cursor-pointer"
                    style={{ borderTop: `3px solid ${t.color}` }}
                  >
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                      <span>TOPIC {t.order}</span>
                      <span>
                        #{t.start_seq}–#{t.end_seq} · {formatTime(duration)}
                      </span>
                    </div>
                    <div className="font-bold text-sm text-white">{t.label}</div>
                    <p className="text-[11px] text-slate-400 leading-relaxed line-clamp-3">
                      {t.summary}
                    </p>

                    <div className="mt-auto pt-2 border-t border-slate-800/80 space-y-2">
                      {driver && (
                        <div className="flex items-center gap-1.5 text-[11px]">
                          <span
                            className="w-5 h-5 rounded-full text-[9px] font-bold text-white flex items-center justify-center"
                            style={{ backgroundColor: driver.color }}
                          >
                            {driver.initials}
                          </span>
                          <span className="text-slate-400">
                            {idx === 0 ? "Opened by" : "Shifted by"}{" "}
                            <strong style={{ color: driver.color }}>
                              {driver.name.split(" ")[0]}
                            </strong>
                          </span>
                        </div>
                      )}
                      <div className="flex flex-wrap gap-1">
                        {t.keywords.slice(0, 4).map((kw) => (
                          <span
                            key={kw}
                            className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300"
                          >
                            {kw}
                          </span>
                        ))}
                      </div>
                    </div>
                  </button>
                  {idx < meeting.topics.length - 1 && (
                    <div className="hidden lg:flex items-center justify-center text-slate-600 shrink-0">
                      <ArrowRight className="w-5 h-5" />
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        )}
      </div>

      {/* Charts Row: Speaking vs Influence & Speaker x Topic Participation */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* Speaking Share vs Influence Scatter */}
        <div className="glass-panel rounded-2xl p-5">
          <h3 className="text-base font-bold text-white flex items-center gap-2 mb-1">
            <Sparkles className="w-4 h-4 text-amber-400" />
            Speaking Share (%) vs. Actual Influence Score
          </h3>
          <p className="text-xs text-slate-400 mb-4">
            Top-left quadrant reveals <strong>quiet influencers</strong>: people
            who spoke less than average yet shaped decisions the most.
          </p>
          <div className="h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 15, right: 25, bottom: 20, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis
                  type="number"
                  dataKey="x"
                  name="Speaking Share"
                  unit="%"
                  stroke="#94A3B8"
                  fontSize={11}
                  label={{
                    value: "Speaking Time Share (%)",
                    position: "insideBottom",
                    offset: -10,
                    fill: "#94A3B8",
                    fontSize: 11,
                  }}
                />
                <YAxis
                  type="number"
                  dataKey="y"
                  name="Influence"
                  domain={[0, 105]}
                  stroke="#94A3B8"
                  fontSize={11}
                  label={{
                    value: "Influence",
                    angle: -90,
                    position: "insideLeft",
                    fill: "#94A3B8",
                    fontSize: 11,
                  }}
                />
                <ZAxis type="number" dataKey="z" range={[120, 480]} />
                <Tooltip
                  cursor={{ strokeDasharray: "3 3" }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const d = payload[0].payload;
                    return (
                      <div className="rounded-xl bg-slate-950 border border-slate-700 p-2.5 text-xs shadow-xl">
                        <div className="font-bold mb-1" style={{ color: d.color }}>
                          {d.name}
                        </div>
                        <div className="text-slate-300">
                          Speaking Share: <strong>{d.x}%</strong>
                        </div>
                        <div className="text-slate-300">
                          Influence Score: <strong>{d.y}/100</strong>
                        </div>
                        <div className="text-slate-400">
                          {d.turns} turns · {d.adopted} idea(s) adopted
                        </div>
                      </div>
                    );
                  }}
                />
                <Scatter data={scatterData}>
                  {scatterData.map((entry, index) => (
                    <Cell key={`pt-${index}`} fill={entry.color} fillOpacity={0.9} />
                  ))}
                </Scatter>
              </ScatterChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap gap-2 mt-2">
            {scatterData.map((d) => (
              <span
                key={d.name}
                className="text-[11px] inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-900 text-slate-300"
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: d.color }}
                />
                {d.shortName}
              </span>
            ))}
          </div>
        </div>

        {/* Stacked Speaker × Topic Participation */}
        <div className="glass-panel rounded-2xl p-5">
          <h3 className="text-base font-bold text-white flex items-center gap-2 mb-1">
            <Mic2 className="w-4 h-4 text-blue-400" />
            Speaker Participation by Topic (Turns)
          </h3>
          <p className="text-xs text-slate-400 mb-4">
            See exactly which speakers dominated each agenda segment.
          </p>
          <div className="h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={participationData}
                margin={{ top: 10, right: 15, left: 0, bottom: 20 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                <XAxis dataKey="topic" stroke="#94A3B8" fontSize={10.5} interval={0} angle={-12} textAnchor="end" height={48} />
                <YAxis allowDecimals={false} stroke="#94A3B8" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0F172A",
                    border: "1px solid rgba(148,163,184,0.25)",
                    borderRadius: "10px",
                    fontSize: "11px",
                  }}
                />
                <Legend wrapperStyle={{ fontSize: "10.5px" }} />
                {meeting.speakers.map((s) => (
                  <Bar
                    key={s.id}
                    dataKey={s.name.split(" ")[0]}
                    stackId="topics"
                    fill={s.color}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Topic Shift Log Table */}
      {meeting.analytics.topic_transitions.length > 0 && (
        <div className="glass-panel rounded-2xl p-5">
          <h3 className="text-base font-bold text-white mb-3">
            Exact Topic Transition Log
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-400 border-b border-slate-800">
                <tr>
                  <th className="py-2 pr-4">Turn</th>
                  <th className="py-2 pr-4">Time</th>
                  <th className="py-2 pr-4">From Topic</th>
                  <th className="py-2 pr-4">To Topic</th>
                  <th className="py-2">Shifted By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {meeting.analytics.topic_transitions.map((tr, i) => (
                  <tr key={i} className="hover:bg-slate-800/30">
                    <td className="py-2.5 pr-4 font-mono text-slate-300">
                      #{tr.seq}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-slate-400">
                      {formatTime(tr.timestamp)}
                    </td>
                    <td className="py-2.5 pr-4">
                      <span
                        className="px-2 py-0.5 rounded-full text-[11px]"
                        style={{
                          color: tr.fromColor,
                          backgroundColor: `${tr.fromColor}20`,
                        }}
                      >
                        {tr.from}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4">
                      <span
                        className="px-2 py-0.5 rounded-full text-[11px]"
                        style={{
                          color: tr.toColor,
                          backgroundColor: `${tr.toColor}20`,
                        }}
                      >
                        {tr.to}
                      </span>
                    </td>
                    <td className="py-2.5 font-semibold" style={{ color: tr.bySpeakerColor }}>
                      {tr.bySpeakerName}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
