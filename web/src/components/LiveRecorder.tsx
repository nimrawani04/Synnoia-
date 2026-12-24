import React, { useEffect, useRef, useState } from "react";
import { AudioWaveform, Check, Loader2, Mic, Pencil, Square, UploadCloud } from "lucide-react";
import { apiUrl } from "../config";
import type { MeetingState, Speaker } from "../types";

interface LiveRecorderProps {
  onMeetingUpdated: (meeting: MeetingState) => void;
  onRenameSpeaker?: (speakerId: string, name: string, role?: string) => Promise<void>;
  onOpenGuide?: () => void;
  /** Increment to trigger a fresh recording immediately from the Hero button */
  autoStartSignal?: number;
}

/** Downsample arbitrary-rate Float32 mono PCM to 16 kHz and encode as 16-bit PCM WAV Blob. */
function encodeWav16k(chunks: Float32Array[], inputSampleRate: number): Blob {
  const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
  const merged = new Float32Array(totalLen);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.length;
  }

  const targetRate = 16000;
  let samples: Float32Array;
  if (inputSampleRate === targetRate) {
    samples = merged;
  } else {
    const ratio = inputSampleRate / targetRate;
    const outLen = Math.max(1, Math.floor(merged.length / ratio));
    samples = new Float32Array(outLen);
    for (let i = 0; i < outLen; i++) {
      const idx = Math.min(merged.length - 1, Math.floor(i * ratio));
      samples[i] = merged[idx];
    }
  }

  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeStr = (pos: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(pos + i, s.charCodeAt(i));
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, "data");
  view.setUint32(40, samples.length * 2, true);

  let pos = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(pos, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    pos += 2;
  }

  return new Blob([buffer], { type: "audio/wav" });
}

interface SpeechRecLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { resultIndex: number; results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

/**
 * Real Microphone Recorder for Synnoia:
 * - Captures ACTUAL raw microphone PCM audio (works on Chrome, Edge, Firefox, Safari, Android & iOS)
 * - Encodes to 16 kHz mono WAV in the browser (no ffmpeg required)
 * - Sends real recorded audio to `POST /api/audio/upload`, where the backend runs
 *   voice diarization (`diarize_samples`) + real Speech-to-Text (`faster-whisper` or Sarvam Saaras)
 *   + dynamic conflict/topic/influence/summary analysis!
 * - No hardcoded speaker limit — supports any number of speakers, and all names can be renamed/merged.
 */
export const LiveRecorder: React.FC<LiveRecorderProps> = ({
  onMeetingUpdated,
  onRenameSpeaker,
  onOpenGuide,
  autoStartSignal = 0,
}) => {
  const [recording, setRecording] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [appendMode, setAppendMode] = useState(false);
  const [level, setLevel] = useState(0);
  const [elapsedS, setElapsedS] = useState(0);
  const [expectedSpeakers, setExpectedSpeakers] = useState<string>("auto");
  const [previewText, setPreviewText] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastDetected, setLastDetected] = useState<Speaker[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");

  const recordingRef = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const procRef = useRef<ScriptProcessorNode | null>(null);
  const chunksRef = useRef<Float32Array[]>([]);
  const sampleRateRef = useRef<number>(48000);
  const timerRef = useRef<number | null>(null);
  const recRef = useRef<SpeechRecLike | null>(null);
  const previewRef = useRef<string>("");

  const cleanupHardware = () => {
    recordingRef.current = false;
    setRecording(false);
    setLevel(0);
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    try {
      recRef.current?.stop();
    } catch {
      // ignore
    }
    recRef.current = null;
    try {
      procRef.current?.disconnect();
    } catch {
      // ignore
    }
    procRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    try {
      ctxRef.current?.close();
    } catch {
      // ignore
    }
    ctxRef.current = null;
  };

  const lastSignalRef = useRef(0);
  useEffect(() => {
    if (autoStartSignal > 0 && autoStartSignal !== lastSignalRef.current) {
      lastSignalRef.current = autoStartSignal;
      if (!recordingRef.current && !processing) {
        startRecording(false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStartSignal]);

  useEffect(() => {
    return () => cleanupHardware();
  }, []);

  const uploadChunks = async (chunks: Float32Array[], sampleRate: number, append: boolean) => {
    if (!chunks.length) {
      setErrorMsg("No audio captured. Please check your microphone and speak for at least 2 seconds.");
      return;
    }
    setProcessing(true);
    setErrorMsg(null);
    setStatusMsg("Analyzing voices & transcribing real audio with Whisper…");
    try {
      const wavBlob = encodeWav16k(chunks, sampleRate);
      const form = new FormData();
      form.append("file", wavBlob, "synnoia-recording.wav");
      form.append(
        "title",
        `Live Recording (${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })})`
      );
      form.append("append", append ? "true" : "false");
      if (expectedSpeakers !== "auto") {
        form.append("expected_speakers", expectedSpeakers);
      }
      if (previewRef.current.trim()) {
        form.append("fallback_transcript", previewRef.current.trim());
      }

      const resp = await fetch(apiUrl("/api/audio/upload"), {
        method: "POST",
        body: form,
      });
      const data = await resp.json();
      if (!resp.ok) {
        setErrorMsg(data.detail || "Could not transcribe recording.");
        setStatusMsg(null);
        return;
      }
      if (data.meeting) {
        const m = data.meeting as MeetingState;
        onMeetingUpdated(m);
        setLastDetected(m.speakers || []);
      }
      setStatusMsg(
        `Transcribed ${data.turns_transcribed} turn(s) across ${data.segments_detected} voice segment(s) via ${data.asr_provider}. Rename any voice below.`
      );
    } catch {
      setErrorMsg("Upload failed. Make sure the Synnoia backend server is running.");
      setStatusMsg(null);
    } finally {
      setProcessing(false);
    }
  };

  const startRecording = async (shouldAppend: boolean) => {
      setErrorMsg(null);
      setPreviewText("");
      setAppendMode(shouldAppend);
      setLastDetected([]);
      chunksRef.current = [];

    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg("Microphone API unavailable. Use HTTPS or http://localhost.");
      return;
    }

    try {
      // Immediately switch to a clean blank meeting when starting a new recording
      if (!shouldAppend) {
        const resp = await fetch(apiUrl("/api/meetings"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: `New Recording (${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })})`,
            description: "Recording in progress — title will auto-update from the discussion.",
          }),
        });
        if (resp.ok) {
          const data = await resp.json();
          if (data.meeting) onMeetingUpdated(data.meeting as MeetingState);
        }
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      streamRef.current = stream;

      const ctx = new AudioContext();
      if (ctx.state === "suspended") {
        await ctx.resume();
      }
      ctxRef.current = ctx;
      sampleRateRef.current = ctx.sampleRate;

      const source = ctx.createMediaStreamSource(stream);
      // ScriptProcessorNode works reliably across Chrome, Safari, Firefox, Android & iOS WebViews
      const processor = ctx.createScriptProcessor(4096, 1, 1);
      procRef.current = processor;

      processor.onaudioprocess = (e) => {
        if (!recordingRef.current) return;
        const input = e.inputBuffer.getChannelData(0);
        chunksRef.current.push(new Float32Array(input));
        let sumSq = 0;
        for (let i = 0; i < input.length; i++) sumSq += input[i] * input[i];
        const rms = Math.sqrt(sumSq / input.length);
        setLevel(Math.min(100, Math.round(rms * 380)));
      };

      source.connect(processor);
      processor.connect(ctx.destination);

      recordingRef.current = true;
      setRecording(true);
      setElapsedS(0);
      setStatusMsg("Recording real microphone audio… Click Stop & Transcribe when done.");

      timerRef.current = window.setInterval(() => {
        setElapsedS((s) => s + 1);
      }, 1000);

      // Optional live caption preview (only for visual feedback while recording;
      // actual words come from real Whisper WAV transcription on Stop!)
      const w = window as unknown as {
        SpeechRecognition?: new () => SpeechRecLike;
        webkitSpeechRecognition?: new () => SpeechRecLike;
      };
      const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
      if (SR) {
        try {
          const rec = new SR();
          rec.lang = "en-IN";
          rec.continuous = true;
          rec.interimResults = true;
          rec.onresult = (ev) => {
            let txt = "";
            for (let i = 0; i < ev.results.length; i++) {
              txt += ev.results[i][0].transcript + " ";
            }
            setPreviewText(txt.trim());
            previewRef.current = txt.trim();
          };
          rec.onerror = () => {};
          rec.onend = () => {};
          recRef.current = rec;
          rec.start();
        } catch {
          // ignore if browser blocks dual access
        }
      }
    } catch {
      setErrorMsg("Microphone permission was denied or no mic was found.");
      cleanupHardware();
    }
  };

  const stopAndTranscribe = async () => {
    const captured = chunksRef.current;
    const sr = sampleRateRef.current;
    const append = appendMode;
    chunksRef.current = [];
    cleanupHardware();
    setPreviewText("");
    await uploadChunks(captured, sr, append);
    previewRef.current = "";
  };

  const mm = Math.floor(elapsedS / 60);
  const ss = (elapsedS % 60).toString().padStart(2, "0");

  return (
    <div className="rounded-xl bg-[#1b1612] border border-[#e7bd64]/22 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition ${
              recording
                ? "bg-rose-500/20 text-rose-300 ring-2 ring-rose-500/50"
                : processing
                  ? "bg-[#e7bd64]/20 text-[#f7e6c4]"
                  : "bg-[#e7bd64]/12 text-[#e7bd64]"
            }`}
          >
            {processing ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <AudioWaveform className={`w-5 h-5 ${recording ? "animate-pulse" : ""}`} />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-medium text-[#f5f4f7]">
                {processing
                  ? "Transcribing Real Audio…"
                  : recording
                    ? `Recording Real Audio · ${mm}:${ss}`
                    : "Real-Time Meeting Recorder"}
              </span>
              {recording && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 font-semibold animate-pulse">
                  REC
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#f5f4f7]/58 whitespace-normal break-words">
              {errorMsg ? (
                <span className="text-rose-300">{errorMsg}</span>
              ) : (
                statusMsg ||
                "Records real mic audio → auto-separates voices → transcribes via Whisper (unlimited speakers)."
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={expectedSpeakers}
            onChange={(e) => setExpectedSpeakers(e.target.value)}
            title="Lock speaker count to prevent phantom extra speakers"
            className="rounded-full bg-[#0e0904] border border-[#e7bd64]/25 px-3 py-1.5 text-[11px] text-[#f7e6c4] focus:outline-none cursor-pointer"
          >
            <option value="auto">Speakers: Auto</option>
            <option value="2">2 Speakers</option>
            <option value="3">3 Speakers</option>
            <option value="4">4 Speakers</option>
            <option value="5">5 Speakers</option>
            <option value="10">10 Speakers</option>
          </select>

          {onOpenGuide && !recording && !processing && (
            <button
              onClick={onOpenGuide}
              className="px-3 py-1.5 rounded-full bg-white/5 hover:bg-white/10 text-[#f5f4f7]/70 text-[11px] font-medium border border-white/10 transition cursor-pointer"
            >
              How it works?
            </button>
          )}

          {recording ? (
            <button
              onClick={stopAndTranscribe}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition cursor-pointer shadow-lg shadow-rose-600/25"
            >
              <Square className="w-3.5 h-3.5" />
              Stop & Transcribe
            </button>
          ) : (
            <>
              <button
                disabled={processing}
                onClick={() => startRecording(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-rose-600 hover:bg-rose-500 disabled:opacity-45 text-white text-xs font-semibold transition cursor-pointer shadow-lg shadow-rose-600/20"
              >
                <Mic className="w-3.5 h-3.5" />
                Record New
              </button>
              <button
                disabled={processing}
                onClick={() => startRecording(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#282420] hover:bg-[#352f29] disabled:opacity-45 text-[#f7e6c4] text-xs font-medium border border-[#e7bd64]/25 transition cursor-pointer"
              >
                <UploadCloud className="w-3.5 h-3.5" />
                Append Audio
              </button>
            </>
          )}
        </div>
      </div>

      {recording && (
        <div className="mt-3 pt-3 border-t border-white/8 space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono text-[#e7bd64] w-14">MIC</span>
            <div className="flex-1 h-2 bg-[#0e0904] rounded-full overflow-hidden">
              <div
                className="h-full gold-gradient-bg transition-all duration-75"
                style={{ width: `${level}%` }}
              />
            </div>
            <span className="text-[10px] font-mono text-[#f5f4f7]/50">
              {level > 12 ? "SPEECH" : "QUIET"}
            </span>
          </div>
          {previewText && (
            <div className="text-[11px] text-[#f7e6c4]/85 italic bg-[#0e0904]/60 border border-[#e7bd64]/15 rounded-lg px-3 py-1.5">
              Live preview: "{previewText}"
            </div>
          )}
        </div>
      )}

      {/* Inline Rename Strip right after a recording finishes */}
      {!recording && !processing && lastDetected.length > 0 && onRenameSpeaker && (
        <div className="mt-3 pt-3 border-t border-white/8 space-y-2">
          <div className="text-[10px] uppercase tracking-[0.16em] text-[#e7bd64] font-medium">
            Detected Voices ({lastDetected.length}) — Click pencil to rename students / participants
          </div>
          <div className="flex flex-wrap gap-2">
            {lastDetected.map((s) => (
              <div
                key={s.id}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-[#0e0904]/70 border border-[#e7bd64]/20"
              >
                <span
                  className="w-4 h-4 rounded-full text-[8px] font-bold text-white flex items-center justify-center shrink-0"
                  style={{ backgroundColor: s.color }}
                >
                  {s.initials}
                </span>
                {editingId === s.id ? (
                  <form
                    className="inline-flex items-center gap-1"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const clean = editName.trim();
                      if (clean) {
                        await onRenameSpeaker(s.id, clean);
                        setLastDetected((prev) =>
                          prev.map((item) =>
                            item.id === s.id
                              ? {
                                  ...item,
                                  name: clean,
                                  initials: clean
                                    .split(/\s+/)
                                    .map((p) => p[0] || "")
                                    .join("")
                                    .slice(0, 2)
                                    .toUpperCase(),
                                }
                              : item
                          )
                        );
                      }
                      setEditingId(null);
                    }}
                  >
                    <input
                      autoFocus
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="w-24 rounded bg-[#1b1612] border border-[#e7bd64]/50 px-1.5 py-0.5 text-[11px] text-[#f5f4f7] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="p-0.5 text-emerald-300 hover:text-emerald-200 cursor-pointer"
                      title="Save name"
                    >
                      <Check className="w-3 h-3" />
                    </button>
                  </form>
                ) : (
                  <>
                    <span className="text-[11px] text-[#f5f4f7] font-medium">
                      {s.name}
                    </span>
                    <button
                      onClick={() => {
                        setEditingId(s.id);
                        setEditName(s.name);
                      }}
                      className="p-0.5 text-[#f5f4f7]/45 hover:text-[#e7bd64] cursor-pointer"
                      title="Rename speaker"
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
