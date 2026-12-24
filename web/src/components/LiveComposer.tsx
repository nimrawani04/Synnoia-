import React, { useRef, useState } from "react";
import { Mic, MicOff, Send, X } from "lucide-react";
import type { Speaker } from "../types";

interface LiveComposerProps {
  speakers: Speaker[];
  open: boolean;
  onClose: () => void;
  onSubmitTurn: (payload: {
    speaker_name: string;
    speaker_role?: string;
    text: string;
    topic_hint?: string;
  }) => Promise<void>;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const LiveComposer: React.FC<LiveComposerProps> = ({
  speakers,
  open,
  onClose,
  onSubmitTurn,
}) => {
  const [speakerName, setSpeakerName] = useState(speakers[0]?.name || "Aarav Mehta");
  const [speakerRole, setSpeakerRole] = useState("Participant");
  const [topicHint, setTopicHint] = useState("");
  const [text, setText] = useState("");
  const [listening, setListening] = useState(false);
  const [sending, setSending] = useState(false);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  if (!open) return null;

  const toggleMic = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const w = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      alert("Browser speech recognition is not supported here. Please type the turn or use Chrome/Edge.");
      return;
    }

    const rec = new SpeechRec();
    rec.lang = "en-IN";
    rec.interimResults = true;
    rec.continuous = true;
    rec.onresult = (ev) => {
      let combined = "";
      for (let i = 0; i < ev.results.length; i++) {
        combined += ev.results[i][0].transcript + " ";
      }
      setText(combined.trim());
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    rec.start();
    setListening(true);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || !speakerName.trim()) return;
    setSending(true);
    try {
      await onSubmitTurn({
        speaker_name: speakerName.trim(),
        speaker_role: speakerRole.trim() || "Participant",
        text: text.trim(),
        topic_hint: topicHint.trim() || undefined,
      });
      setText("");
      setTopicHint("");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed bottom-4 right-4 left-4 md:left-auto md:w-[460px] z-50 glass-panel rounded-2xl p-4 shadow-2xl border border-blue-500/35">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h3 className="text-sm font-bold text-white">
            Add Live Turn (Speak or Type)
          </h3>
          <p className="text-[11px] text-slate-400">
            Updates sequence, conflicts, topics & influence graphs instantly.
          </p>
        </div>
        <button
          onClick={onClose}
          className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Quick speaker chips */}
      {speakers.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-3">
          {speakers.slice(0, 10).map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setSpeakerName(s.name);
                setSpeakerRole(s.role);
              }}
              className={`px-2 py-1 rounded-full text-[10.5px] font-semibold flex items-center gap-1 border transition cursor-pointer ${
                speakerName === s.name
                  ? "text-white border-white/50"
                  : "text-slate-300 border-slate-700 bg-slate-900/60"
              }`}
              style={{
                backgroundColor:
                  speakerName === s.name ? `${s.color}CC` : undefined,
              }}
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: s.color }}
              />
              {s.name.split(" ")[0]}
            </button>
          ))}
        </div>
      )}

      <form onSubmit={handleSend} className="space-y-2.5">
        <div className="grid grid-cols-2 gap-2">
          <input
            type="text"
            placeholder="Speaker name"
            value={speakerName}
            onChange={(e) => setSpeakerName(e.target.value)}
            className="rounded-lg bg-slate-900/90 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
          />
          <input
            type="text"
            placeholder="Topic hint (optional)"
            value={topicHint}
            onChange={(e) => setTopicHint(e.target.value)}
            className="rounded-lg bg-slate-900/90 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
          />
        </div>

        <textarea
          rows={3}
          placeholder='e.g. "I disagree with delaying to March. What if we launch a phased beta in February instead?"'
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="w-full rounded-lg bg-slate-900/90 border border-slate-700 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 resize-none"
        />

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={toggleMic}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition cursor-pointer ${
              listening
                ? "bg-rose-500/20 text-rose-200 border-rose-500/50 animate-pulse"
                : "bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700"
            }`}
          >
            {listening ? (
              <>
                <MicOff className="w-3.5 h-3.5" /> Stop Mic
              </>
            ) : (
              <>
                <Mic className="w-3.5 h-3.5" /> Dictate Turn
              </>
            )}
          </button>

          <button
            type="submit"
            disabled={sending || !text.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs font-semibold transition cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            {sending ? "Analyzing…" : "Send & Analyze"}
          </button>
        </div>
      </form>
    </div>
  );
};
