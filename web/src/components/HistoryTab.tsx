import React, { useState } from "react";
import { Copy, Download, FileAudio, FileText, FolderOpen, GitMerge, Link2, Pencil, Plus, Printer, Trash2, Upload, Users } from "lucide-react";
import type { MeetingSummary, Speaker } from "../types";

interface HistoryTabProps {
  meetings: MeetingSummary[];
  speakers: Speaker[];
  activeId: string;
  onActivate: (id: string) => Promise<void>;
  onCreate: (title: string, description: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onLoadDemo: () => Promise<void>;
  onImport: (file: File, title?: string) => Promise<void>;
  onUploadAudio: (file: File, title?: string) => Promise<void>;
  onRenameSpeaker: (speakerId: string, name: string, role?: string) => Promise<void>;
  onMergeSpeakers: (sourceId: string, targetId: string) => Promise<void>;
}

export const HistoryTab: React.FC<HistoryTabProps> = ({
  meetings,
  speakers,
  activeId,
  onActivate,
  onCreate,
  onDelete,
  onLoadDemo,
  onImport,
  onUploadAudio,
  onRenameSpeaker,
  onMergeSpeakers,
}) => {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [mergeSource, setMergeSource] = useState("");
  const [mergeTarget, setMergeTarget] = useState("");
  const [shareCopied, setShareCopied] = useState(false);

  const handleCopyShareLink = async () => {
    const shareUrl = `${window.location.origin}/?meeting=${encodeURIComponent(activeId)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      window.prompt("Copy this shareable meeting link:", shareUrl);
    }
    setShareCopied(true);
    window.setTimeout(() => setShareCopied(false), 2200);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await onCreate(title, description);
    setTitle("");
    setDescription("");
  };

  return (
    <div className="space-y-6">
      {/* Create New Meeting */}
      <div className="glass-panel rounded-2xl p-5">
        <h2 className="text-base font-bold text-white mb-1 flex items-center gap-2">
          <Plus className="w-4 h-4 text-blue-400" />
          Start a New Blank Meeting
        </h2>
        <p className="text-xs text-slate-400 mb-4">
          Record turns manually or dictate via your microphone and watch Synnio
          detect speakers, conflicts, topic shifts, and influence graphs live.
        </p>
        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            type="text"
            placeholder="Meeting title (e.g., Design Sprint Sync)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="rounded-xl bg-slate-900/80 border border-slate-700/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
          />
          <input
            type="text"
            placeholder="Optional description or agenda"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="rounded-xl bg-slate-900/80 border border-slate-700/80 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
          />
          <button
            type="submit"
            className="rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold px-4 py-2.5 transition cursor-pointer"
          >
            Create & Open Meeting
          </button>
        </form>
      </div>

      {/* Export Active Meeting */}
      <div className="glass-panel rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-white">
            Export Active Meeting Report
          </h3>
          <p className="text-xs text-slate-400">
            Download the full sequenced transcript with attribution, conflicts,
            topic shifts, and influence scores.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={handleCopyShareLink}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#e7bd64]/18 hover:bg-[#e7bd64]/28 text-[#f7e6c4] text-xs font-semibold border border-[#e7bd64]/35 transition cursor-pointer"
          >
            {shareCopied ? <Copy className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
            {shareCopied ? "Share Link Copied!" : "Copy Share Link"}
          </button>
          <a
            href="/api/export/doc"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600/25 hover:bg-blue-600/35 text-blue-100 text-xs font-semibold border border-blue-400/35 transition"
          >
            <FileText className="w-3.5 h-3.5" />
            Download Word (.doc)
          </a>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold border border-slate-700 transition cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Save PDF / Print
          </button>
          <a
            href="/api/export/csv"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold border border-slate-700 transition"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </a>
          <a
            href="/api/export/json"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold border border-slate-700 transition"
          >
            <Download className="w-3.5 h-3.5" />
            JSON
          </a>
          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600/20 hover:bg-amber-600/30 text-amber-200 text-xs font-semibold border border-amber-500/35 transition cursor-pointer">
            <FileAudio className="w-3.5 h-3.5" />
            Upload Audio (WAV/MP3/M4A)
            <input
              type="file"
              accept=".wav,.mp3,.m4a,.webm,.ogg,audio/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file) await onUploadAudio(file);
                e.target.value = "";
              }}
            />
          </label>
          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-600/20 hover:bg-violet-600/30 text-violet-200 text-xs font-semibold border border-violet-500/35 transition cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            Import TXT / CSV / JSON
            <input
              type="file"
              accept=".txt,.csv,.json"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file) await onImport(file);
                e.target.value = "";
              }}
            />
          </label>
          <button
            onClick={onLoadDemo}
            className="px-3.5 py-2 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-200 text-xs font-semibold border border-emerald-500/35 transition cursor-pointer"
          >
            Restore 20-Speaker Demo
          </button>
        </div>
      </div>

      {/* Speaker Rename & Merge Manager */}
      {speakers.length > 0 && (
        <div className="glass-panel rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-cyan-400" />
                Manage Speakers (Rename & Merge)
              </h3>
              <p className="text-xs text-slate-400">
                Rename auto-detected voices (like "Speaker 1") to real names, or
                merge duplicate voice clusters into one person.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {speakers.map((s) => (
              <div
                key={s.id}
                className="flex items-center gap-2 p-2 rounded-xl bg-slate-900/65 border border-slate-800"
              >
                <span
                  className="w-7 h-7 rounded-full text-[10px] font-bold text-white flex items-center justify-center shrink-0"
                  style={{ backgroundColor: s.color }}
                >
                  {s.initials}
                </span>
                {editingId === s.id ? (
                  <form
                    className="flex-1 flex gap-1 min-w-0"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (editName.trim()) {
                        await onRenameSpeaker(s.id, editName.trim());
                      }
                      setEditingId(null);
                    }}
                  >
                    <input
                      autoFocus
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="flex-1 min-w-0 rounded bg-slate-950 border border-blue-500 px-1.5 py-0.5 text-xs text-white focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="text-[10px] px-1.5 py-0.5 rounded bg-blue-600 text-white cursor-pointer"
                    >
                      Save
                    </button>
                  </form>
                ) : (
                  <>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold text-white truncate">
                        {s.name}
                      </div>
                      <div className="text-[10px] text-slate-500 truncate">
                        {s.turn_count} turns
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setEditingId(s.id);
                        setEditName(s.name);
                      }}
                      className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                      title="Rename speaker"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            ))}
          </div>

          {speakers.length >= 2 && (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/70">
              <GitMerge className="w-4 h-4 text-violet-400" />
              <span className="text-xs text-slate-300 font-medium">Merge duplicate speaker:</span>
              <select
                value={mergeSource}
                onChange={(e) => setMergeSource(e.target.value)}
                className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
              >
                <option value="">Select source…</option>
                {speakers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.turn_count}t)
                  </option>
                ))}
              </select>
              <span className="text-xs text-slate-500">into</span>
              <select
                value={mergeTarget}
                onChange={(e) => setMergeTarget(e.target.value)}
                className="rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-1.5 text-xs text-white"
              >
                <option value="">Select target…</option>
                {speakers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.turn_count}t)
                  </option>
                ))}
              </select>
              <button
                disabled={!mergeSource || !mergeTarget || mergeSource === mergeTarget}
                onClick={async () => {
                  await onMergeSpeakers(mergeSource, mergeTarget);
                  setMergeSource("");
                  setMergeTarget("");
                }}
                className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white text-xs font-semibold transition cursor-pointer"
              >
                Merge & Recompute Graphs
              </button>
            </div>
          )}
        </div>
      )}

      {/* Saved Meetings List */}
      <div className="glass-panel rounded-2xl p-5">
        <h3 className="text-base font-bold text-white mb-4 flex items-center gap-2">
          <FolderOpen className="w-4 h-4 text-amber-400" />
          Saved Meetings ({meetings.length})
        </h3>
        <div className="space-y-2.5">
          {meetings.map((m) => {
            const isActive = m.id === activeId;
            return (
              <div
                key={m.id}
                className={`rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 border transition ${
                  isActive
                    ? "bg-blue-950/30 border-blue-500/50"
                    : "bg-slate-900/60 border-slate-800/80 hover:border-slate-600"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-white truncate">
                      {m.title}
                    </span>
                    {isActive && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30 font-semibold">
                        ACTIVE
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    {m.speaker_count} speakers · {m.turn_count} turns ·{" "}
                    {m.topic_count} topics · {m.idea_count} ideas ·{" "}
                    {m.conflict_count} conflicts
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {!isActive && (
                    <>
                      <button
                        onClick={() => onActivate(m.id)}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white transition cursor-pointer"
                      >
                        Open
                      </button>
                      <button
                        onClick={() => onDelete(m.id)}
                        className="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/25 text-rose-300 transition cursor-pointer"
                        title="Delete meeting"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
