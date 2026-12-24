import React from "react";
import {
  AlertTriangle,
  ArrowRight,
  FileAudio,
  GitBranch,
  Mic,
  Network,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";

interface GuideTabProps {
  onOpenDashboard: () => void;
  onOpenSpeakers: () => void;
}

const STEPS = [
  {
    num: "01",
    icon: Mic,
    title: "Record or Upload Real Audio",
    detail:
      "Click Record New to capture live microphone audio from your meeting (any browser, Android, or iOS). When you click Stop & Transcribe, Synnoia encodes 16 kHz WAV audio and sends it to the built-in Whisper engine to transcribe the real words spoken. You can also upload .wav, .mp3, .m4a, or .webm recordings — or import .txt/.csv/.json transcripts.",
  },
  {
    num: "02",
    icon: Users,
    title: "Separate, Rename & Merge Unlimited Speakers",
    detail:
      "There is NO 20-speaker cap. Synnoia detects each distinct voice automatically (Speaker 1, Speaker 2, ... Speaker 50+). Open Speakers & Audio to rename auto-detected labels to real teammate names or merge two duplicate voice clusters into one person — all graphs recalculate instantly.",
  },
  {
    num: "03",
    icon: Sparkles,
    title: "See Exact Order & Short Summary",
    detail:
      "The Order & Timeline view tracks who spoke first, second, third, and every turn after on a color-coded swimlane Gantt chart. Synnoia also writes a short auto-generated Meeting Summary with Key Decisions, Open Conflicts, and Action Items.",
  },
  {
    num: "04",
    icon: Network,
    title: "Explore the Influence Graph & Idea Lineage",
    detail:
      "See whose words truly shaped the meeting. Click any speaker node in the directed radial Influence Graph to isolate who built upon, supported, adopted, or challenged their ideas. Quiet influencers (low talk time, high impact) are highlighted automatically.",
  },
  {
    num: "05",
    icon: AlertTriangle,
    title: "Capture & Resolve Conflicts",
    detail:
      "Every disagreement between participants is captured side-by-side with exact turn numbers, quotes, and severity. Mark conflicts as Resolved, Compromise, or Reopen right inside the Conflicts tab.",
  },
  {
    num: "06",
    icon: GitBranch,
    title: "Track Topic Shifts & Export Reports",
    detail:
      "Topics & Flow shows how the agenda evolved mid-meeting, who steered each transition, and who dominated each topic. Export full meetings anytime as CSV or JSON from Speakers & Audio.",
  },
];

export const GuideTab: React.FC<GuideTabProps> = ({
  onOpenDashboard,
  onOpenSpeakers,
}) => {
  return (
    <div className="space-y-6">
      {/* Intro Hero */}
      <div className="rounded-2xl bg-gradient-to-br from-[#231b12] via-[#18130e] to-[#130f0c] border border-[#e7bd64]/24 p-6">
        <div className="eyebrow-row mb-3">
          <span className="eyebrow-ring" />
          <span>About Synnoia</span>
        </div>
        <h2 className="text-2xl sm:text-3xl font-normal tracking-[-0.02em] text-[#f5f4f7] mb-3">
          What is <span className="text-[#f7e6c4]">Synnoia</span>?
        </h2>
        <p className="text-sm text-[#f5f4f7]/75 leading-relaxed max-w-[780px]">
          <strong>Synnoia</strong> is a real-time, voice-first meeting intelligence studio designed for
          group meetings of <strong>any size</strong> (10, 20, 50, or more participants).
          Instead of just dumping a wall of text transcript, Synnoia listens to who said what <strong>first</strong>,
          tracks the exact speaking order, flags <strong>conflicts</strong>, maps <strong>topic shifts</strong>,
          draws interactive <strong>influence graphs</strong>, shows whose ideas actually worked out,
          and writes a concise meeting summary.
        </p>

        <div className="mt-5 flex flex-wrap gap-2.5">
          <button
            onClick={onOpenDashboard}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full gold-gradient-bg text-[#0e0904] text-xs font-semibold hover:brightness-110 transition cursor-pointer"
          >
            Go to Dashboard <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onOpenSpeakers}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#282420] hover:bg-[#352f29] text-[#f7e6c4] text-xs font-medium border border-[#e7bd64]/25 transition cursor-pointer"
          >
            <FileAudio className="w-3.5 h-3.5" /> Upload Audio / Rename Speakers
          </button>
        </div>
      </div>

      {/* Step-by-step How to Use */}
      <div>
        <h3 className="text-xs uppercase tracking-[0.2em] text-[#e7bd64] font-medium mb-3">
          How to Use Synnoia (Step by Step)
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.num}
                className="rounded-xl bg-[#1b1612] border border-[#e7bd64]/12 p-4 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-[#e7bd64]/14 text-[#e7bd64] flex items-center justify-center">
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="text-sm font-medium text-[#f5f4f7]">
                      {step.title}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono text-[#e7bd64]/70">
                    {step.num}
                  </span>
                </div>
                <p className="text-xs text-[#f5f4f7]/68 leading-relaxed">
                  {step.detail}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Tips & Privacy */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl bg-[#1b1612] border border-[#e7bd64]/12 p-5">
          <h4 className="text-sm font-medium text-[#f7e6c4] mb-2.5">
            Tips for Accurate Real-World Recordings
          </h4>
          <ul className="space-y-1.5 text-xs text-[#f5f4f7]/72 list-disc list-inside leading-relaxed">
            <li>Place the microphone centrally and avoid heavy background echo.</li>
            <li>Speak for at least 2–3 seconds per turn with short pauses between speakers.</li>
            <li>If two turns get assigned to the same speaker or split into two, use <strong>Rename & Merge</strong> inside <em>Speakers & Audio</em>.</li>
            <li>The built-in 20-speaker dataset is just a sample — you can record or import meetings with <strong>any number of people</strong>.</li>
            <li>For noisy large rooms, install optional <code>sherpa-onnx</code> (CAM++ neural embeddings) and configure <code>SARVAM_API_KEY</code> or <code>GEMINI_API_KEY</code> in <code>.env</code>.</li>
          </ul>
        </div>

        <div className="rounded-xl bg-[#1b1612] border border-[#e7bd64]/12 p-5">
          <h4 className="text-sm font-medium text-[#f7e6c4] mb-2.5 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#e7bd64]" />
            Privacy & Local-First Design
          </h4>
          <ul className="space-y-1.5 text-xs text-[#f5f4f7]/72 list-disc list-inside leading-relaxed">
            <li><strong>Zero API keys required:</strong> Synnoia runs local <code>faster-whisper</code> transcription and its built-in rule analyzer directly on your machine.</li>
            <li><strong>No raw audio stored permanently:</strong> Uploaded/recorded temporary WAV files are deleted immediately after transcription finishes.</li>
            <li><strong>Works everywhere:</strong> Host the web app on <strong>Vercel</strong> (PWA installable on phones), run the Python backend locally or in the cloud, and build native apps with the included <strong>Android (Gradle)</strong> & <strong>iOS (Xcode)</strong> projects.</li>
          </ul>
        </div>
      </div>
    </div>
  );
};
