import React from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Download,
  GitBranch,
  GraduationCap,
  Laptop,
  Mic,
  Network,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Users,
} from "lucide-react";
import { SynnioLogo } from "./SynnioLogo";
import { InstallAppButton } from "./InstallAppButton";

interface AboutPageProps {
  onBackHome: () => void;
  onOpenStudio: () => void;
}

const FEATURES = [
  {
    icon: Mic,
    title: "Real Audio Recording + Whisper",
    desc: "Captures actual microphone audio (16 kHz WAV), works across Chrome, Edge, Firefox, Safari, Android, and iOS, and transcribes real spoken words with local Whisper.",
  },
  {
    icon: Users,
    title: "Unlimited Speakers + Rename",
    desc: "No 20 or 30 person limit. Built for classrooms, group discussions, and large meetings. Rename Speaker 1, Speaker 2, ... to real names right after recording or merge duplicates.",
  },
  {
    icon: GraduationCap,
    title: "Classroom & Discussion Scoring",
    desc: "Teachers can see who spoke first, how often each student contributed, whose points influenced peers the most, and export full records as CSV/JSON for fair grading.",
  },
  {
    icon: Network,
    title: "Influence Graph & Idea Lineage",
    desc: "Interactive dual-ring graph showing who built upon, supported, adopted, or challenged whose ideas — automatically spotting quiet high-impact voices.",
  },
  {
    icon: AlertTriangle,
    title: "Conflicts & Resolution Tracking",
    desc: "Captures disagreements side-by-side with exact quotes and turn numbers. Mark conflicts as Resolved, Compromise, or Open.",
  },
  {
    icon: GitBranch,
    title: "Topic Shifts & Short Summary",
    desc: "Maps how the agenda changed mid-discussion, who steered each shift, and writes an instant short summary with Key Decisions and Action Items.",
  },
];

export const AboutPage: React.FC<AboutPageProps> = ({
  onBackHome,
  onOpenStudio,
}) => {
  return (
    <div className="min-h-screen bg-[#0e0904] text-[#f5f4f7] relative overflow-x-hidden">
      {/* Subtle warm radial glow */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            "radial-gradient(ellipse 65% 45% at 50% 0%, rgba(231,189,100,0.14), rgba(14,9,4,0) 70%)",
        }}
      />

      {/* Top Bar */}
      <header className="sticky top-0 z-40 bg-[#0e0904]/85 backdrop-blur-xl border-b border-[#e7bd64]/14">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-[72px] flex items-center justify-between gap-4">
          <button onClick={onBackHome} className="cursor-pointer" aria-label="Back to Synnoia">
            <SynnioLogo size={24} />
          </button>

          <div className="flex items-center gap-2.5">
            <InstallAppButton />
            <button
              onClick={onOpenStudio}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full gold-gradient-bg text-[#0e0904] text-xs font-semibold uppercase tracking-[0.08em] hover:brightness-110 transition cursor-pointer"
            >
              Open Studio <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 max-w-6xl mx-auto px-5 sm:px-8 py-12 sm:py-16 space-y-14">
        {/* Back button + Hero */}
        <div className="space-y-6">
          <button
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-xs text-[#e7bd64] hover:underline cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Landing Story
          </button>

          <div className="eyebrow-row">
            <span className="eyebrow-ring" />
            <span>About Synnoia</span>
          </div>

          <h1
            className="font-normal tracking-[-0.025em] leading-[1.08] max-w-3xl"
            style={{ fontSize: "clamp(32px, 5vw, 56px)" }}
          >
            Understand Every Voice.
            <span className="block text-[#f7e6c4]">In Any Size Discussion.</span>
          </h1>

          <p className="text-base sm:text-lg text-[#f5f4f7]/72 leading-relaxed max-w-2xl">
            <strong className="text-[#f5f4f7]">Synnoia</strong> is a real-time, voice-first meeting and
            classroom discussion intelligence platform. Whether it&apos;s a 2-person brainstorming chat,
            a 20-person launch review, or a 60-student class debate, Synnoia listens to real audio,
            tracks exact speaking order, maps conflicts and topic shifts, identifies whose ideas
            influenced the room most, and generates clear summaries and graphs.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              onClick={onOpenStudio}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#f5f4f7] text-[#0e0904] text-xs font-semibold uppercase tracking-[0.09em] hover:bg-[#f7e6c4] transition cursor-pointer"
            >
              Launch Live Studio <ArrowRight className="w-4 h-4" />
            </button>
            <InstallAppButton label="Download for Laptop & Phone" className="px-5 py-3 text-xs" />
          </div>
        </div>

        {/* Download / Install Everywhere Section */}
        <section className="rounded-2xl bg-[#151210] border border-[#e7bd64]/20 p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="eyebrow-row mb-2">
                <span className="eyebrow-ring" />
                <span>Download & Install</span>
              </div>
              <h2 className="text-2xl font-normal text-[#f5f4f7]">
                Use Synnoia on Your Laptop, Android, or iPhone
              </h2>
            </div>
            <InstallAppButton label="Install Now" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="rounded-xl bg-[#1b1612] border border-[#e7bd64]/14 p-5 space-y-2">
              <div className="w-9 h-9 rounded-lg bg-[#e7bd64]/14 text-[#e7bd64] flex items-center justify-center">
                <Laptop className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-semibold text-[#f5f4f7]">
                Windows (Microsoft)
              </h3>
              <p className="text-xs text-[#f5f4f7]/68 leading-relaxed">
                Open in <strong>Edge</strong> or <strong>Chrome</strong> and click{" "}
                <strong>Install App</strong> (or the ⊕ icon in the address bar) to add Synnoia to
                your Start Menu. For local backend: run <code>python run.py</code> in PowerShell.
              </p>
            </div>

            <div className="rounded-xl bg-[#1b1612] border border-[#e7bd64]/14 p-5 space-y-2">
              <div className="w-9 h-9 rounded-lg bg-[#e7bd64]/14 text-[#e7bd64] flex items-center justify-center">
                <Laptop className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-semibold text-[#f5f4f7]">
                macOS (Apple)
              </h3>
              <p className="text-xs text-[#f5f4f7]/68 leading-relaxed">
                In <strong>Chrome</strong> or <strong>Edge</strong> click{" "}
                <strong>Install App</strong>, or in <strong>Safari</strong> use{" "}
                <em>File → Add to Dock</em>. For local backend: run{" "}
                <code>python3 run.py</code> in Terminal.
              </p>
            </div>

            <div className="rounded-xl bg-[#1b1612] border border-[#e7bd64]/14 p-5 space-y-2">
              <div className="w-9 h-9 rounded-lg bg-[#e7bd64]/14 text-[#e7bd64] flex items-center justify-center">
                <Laptop className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-semibold text-[#f5f4f7]">
                Linux (Ubuntu / Fedora / Arch)
              </h3>
              <p className="text-xs text-[#f5f4f7]/68 leading-relaxed">
                In <strong>Chrome</strong>, <strong>Chromium</strong>, or <strong>Edge</strong>{" "}
                click <strong>Install App</strong> to pin Synnoia to your desktop launcher. Run the
                local backend with <code>python3 run.py</code>.
              </p>
            </div>

            <div className="rounded-xl bg-[#1b1612] border border-[#e7bd64]/14 p-5 space-y-2">
              <div className="w-9 h-9 rounded-lg bg-[#e7bd64]/14 text-[#e7bd64] flex items-center justify-center">
                <Smartphone className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-semibold text-[#f5f4f7]">
                Android Phone / Tablet
              </h3>
              <p className="text-xs text-[#f5f4f7]/68 leading-relaxed">
                Tap browser menu (⋮) → <strong>Install app</strong> for instant PWA installation,
                or build a native APK from the included <code>web/android/</code> Gradle project
                using Android Studio or <code>.\gradlew assembleDebug</code>.
              </p>
            </div>

            <div className="rounded-xl bg-[#1b1612] border border-[#e7bd64]/14 p-5 space-y-2">
              <div className="w-9 h-9 rounded-lg bg-[#e7bd64]/14 text-[#e7bd64] flex items-center justify-center">
                <Download className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-semibold text-[#f5f4f7]">
                iPhone / iPad (iOS)
              </h3>
              <p className="text-xs text-[#f5f4f7]/68 leading-relaxed">
                Open in <strong>Safari</strong> → tap <strong>Share (↑)</strong> →{" "}
                <strong>Add to Home Screen</strong>. A native Xcode project is also included at{" "}
                <code>web/ios/</code> for App Store / TestFlight builds on macOS.
              </p>
            </div>

            <div className="rounded-xl bg-[#1b1612] border border-[#e7bd64]/14 p-5 space-y-2">
              <div className="w-9 h-9 rounded-lg bg-[#e7bd64]/14 text-[#e7bd64] flex items-center justify-center">
                <Mic className="w-5 h-5" />
              </div>
              <h3 className="text-sm font-semibold text-[#f5f4f7]">
                Desktop User Tips
              </h3>
              <p className="text-xs text-[#f5f4f7]/68 leading-relaxed">
                Use <code>http://localhost:8000</code> (or HTTPS) so browsers allow microphone access.
                Allow mic permissions when prompted, pick your known speaker count (or{" "}
                <code>Auto</code>), and click <strong>Stop &amp; Transcribe</strong> when done.
              </p>
            </div>
          </div>
        </section>

        {/* Core Features Grid */}
        <section className="space-y-5">
          <div>
            <div className="eyebrow-row mb-2">
              <span className="eyebrow-ring" />
              <span>What Synnoia Does</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-normal text-[#f5f4f7]">
              Everything You Need to Analyze Group Conversations
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {FEATURES.map((f) => {
              const Icon = f.icon;
              return (
                <div
                  key={f.title}
                  className="rounded-xl bg-[#151210] border border-[#e7bd64]/14 p-5 space-y-2.5"
                >
                  <div className="w-9 h-9 rounded-lg bg-[#e7bd64]/14 text-[#e7bd64] flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm font-semibold text-[#f5f4f7]">{f.title}</h3>
                  <p className="text-xs text-[#f5f4f7]/68 leading-relaxed">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* How to Use + Accuracy Tips */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rounded-2xl bg-[#151210] border border-[#e7bd64]/16 p-6 space-y-3">
            <h3 className="text-base font-medium text-[#f7e6c4] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#e7bd64]" />
              Quick Start: 4 Easy Steps
            </h3>
            <ol className="space-y-2.5 text-xs sm:text-sm text-[#f5f4f7]/75 list-decimal list-inside leading-relaxed">
              <li>
                Open <strong>Studio</strong> and pick the <strong>Expected speakers</strong> count
                (e.g., <code>2</code> for a 2-person test, or <code>Auto</code> for an unknown crowd size).
              </li>
              <li>
                Click <strong>Record New</strong>, pause briefly (~0.6s) when switching speakers, then click{" "}
                <strong>Stop &amp; Transcribe</strong>.
              </li>
              <li>
                Rename <code>Speaker 1</code>, <code>Speaker 2</code>, … directly beneath the recorder
                (or merge duplicates inside <em>Speakers &amp; Audio</em>).
              </li>
              <li>
                Explore <strong>Order &amp; Timeline</strong>, <strong>Influence Graph</strong>,{" "}
                <strong>Conflicts</strong>, and <strong>Topics &amp; Flow</strong>, or export CSV/JSON.
              </li>
            </ol>
          </div>

          <div className="rounded-2xl bg-[#151210] border border-[#e7bd64]/16 p-6 space-y-3">
            <h3 className="text-base font-medium text-[#f7e6c4] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#e7bd64]" />
              Privacy & Voice Separation Note
            </h3>
            <p className="text-xs sm:text-sm text-[#f5f4f7]/75 leading-relaxed">
              Synnoia runs locally with <strong>no API keys required</strong> and deletes temporary
              WAV audio immediately after transcription. Out of the box, speaker separation uses
              built-in acoustic pitch + MFCC clustering (best when you select the known speaker count
              like <strong>2 speakers</strong> and leave short pauses between turns).
            </p>
            <p className="text-xs text-[#f5f4f7]/60 leading-relaxed">
              For large noisy classrooms with 20–100 overlapping voices, install optional neural
              voice embeddings (<code>sherpa-onnx</code> CAM++) or provide per-participant audio tracks
              for studio-grade accuracy.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
};
