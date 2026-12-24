import { useCallback, useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { useMeetingStore } from "./store/useMeetingStore";
import { FibreStage } from "./components/FibreStage";
import { SynnioLogo } from "./components/SynnioLogo";
import { SynnioDashboard, type DashboardSection } from "./components/SynnioDashboard";
import { LiveComposer } from "./components/LiveComposer";
import { AboutPage } from "./components/AboutPage";
import { InstallAppButton } from "./components/InstallAppButton";
import { useScrambleText } from "./lib/useScrambleText";

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - clamp01(t), 3);
}

/**
 * Synnio — Scroll-driven Energy Fibres Stage + Live 20-Speaker Dashboard
 * - `#track` defines the 18-unit scroll length
 * - `#stage` is fixed fullscreen holding the WebGL2 gold fibre canvas,
 *   four choreographed text moments, and the rising #151210 product dashboard.
 */
export default function App() {
  const {
    meeting,
    meetings,
    system,
    connected,
    error,
    selectedSpeakerId,
    selectedTopicId,
    isPlayingDemo,
    composerOpen,
    setMeeting,
    setSelectedSpeakerId,
    setSelectedTopicId,
    setComposerOpen,
    connectSocket,
    loadDemo,
    playDemo,
    stopDemo,
    createMeeting,
    activateMeeting,
    deleteMeeting,
    addTurn,
    importTranscript,
    uploadAudio,
    renameSpeaker,
    mergeSpeakers,
    resolveConflict,
    updateIdeaStatus,
  } = useMeetingStore();

  const [dashSection, setDashSection] = useState<DashboardSection>("home");
  const [showAboutPage, setShowAboutPage] = useState<boolean>(
    () => typeof window !== "undefined" && window.location.pathname === "/about"
  );
  const [secBActive, setSecBActive] = useState(false);
  const [secCActive, setSecCActive] = useState(false);
  const [heroActive, setHeroActive] = useState(false);
  const [dashInteractive, setDashInteractive] = useState(false);
  const [autoStartSignal, setAutoStartSignal] = useState(0);

  const tauRef = useRef(3.2);
  const scrollSRef = useRef(0);

  const heroElRef = useRef<HTMLDivElement | null>(null);
  const secBElRef = useRef<HTMLDivElement | null>(null);
  const secCElRef = useRef<HTMLDivElement | null>(null);
  const dashElRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    connectSocket();
    const timer = window.setTimeout(() => setHeroActive(true), 120);
    return () => window.clearTimeout(timer);
  }, [connectSocket]);

  const scrollToStoryUnit = useCallback((sUnit: number) => {
    const K = 0.22 * window.innerHeight;
    window.scrollTo({ top: sUnit * K, behavior: "smooth" });
  }, []);

  const openAboutPage = useCallback(() => {
    setShowAboutPage(true);
    try {
      window.history.pushState({}, "", "/about");
    } catch {
      // ignore
    }
    window.scrollTo({ top: 0 });
  }, []);

  const closeAboutPage = useCallback(
    (jumpToStudio = false) => {
      setShowAboutPage(false);
      try {
        window.history.pushState({}, "", "/");
      } catch {
        // ignore
      }
      if (jumpToStudio) {
        window.setTimeout(() => scrollToStoryUnit(18.0), 40);
      } else {
        window.scrollTo({ top: 0 });
      }
    },
    [scrollToStoryUnit]
  );

  const openDashboardSection = useCallback(
    (sec: DashboardSection, freshMeeting = false) => {
      setShowAboutPage(false);
      setDashSection(sec);
      if (freshMeeting) {
        createMeeting(
          `New Meeting (${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })})`,
          "Ready to record real audio, import a transcript, or add turns."
        );
      }
      scrollToStoryUnit(18.0);
    },
    [scrollToStoryUnit, createMeeting]
  );

  // Sync DOM transforms inside the single WebGL2 rAF loop
  const handleTick = useCallback((tau: number) => {
    // 1. Hero fade/lift (starts softly and fades out cleanly before hitting the top nav logo)
    if (heroElRef.current) {
      const p = clamp01((tau - 3.35) / 0.55);
      heroElRef.current.style.opacity = String(1 - p);
      heroElRef.current.style.transform = `translate3d(0, ${-p * 120}px, 0)`;
      heroElRef.current.style.pointerEvents = p > 0.7 ? "none" : "auto";
    }

    // 2. Section B scramble trigger + slide (τ 4.8 → 7.9)
    const shouldB = tau >= 4.7;
    if (shouldB) setSecBActive((prev) => (prev ? prev : true));
    if (secBElRef.current) {
      const inP = clamp01((tau - 4.7) / 0.45);
      const outP = clamp01((tau - 7.0) / 0.9);
      const op = inP * (1 - outP);
      secBElRef.current.style.opacity = String(op);
      secBElRef.current.style.transform = `translate3d(0, ${-outP * 50 + (1 - inP) * 18}px, 0)`;
    }

    // 3. Section C scramble trigger + slide (τ 13.8 → 16.45)
    const shouldC = tau >= 13.8;
    if (shouldC) setSecCActive((prev) => (prev ? prev : true));
    if (secCElRef.current) {
      const inP = clamp01((tau - 13.8) / 0.45);
      const outP = clamp01((tau - 15.75) / 0.7);
      const op = inP * (1 - outP);
      secCElRef.current.style.opacity = String(op);
      secCElRef.current.style.transform = `translate3d(-50%, ${-outP * 42 + (1 - inP) * 16}px, 0)`;
    }

    // 4. Product Dashboard rise & 3D tilt straightening (48° → 0° over τ 19.2 → 22.6)
    if (dashElRef.current) {
      const p = clamp01((tau - 19.2) / 3.2);
      const e = easeOutCubic(p);
      const tiltDeg = (1 - e) * 48;
      const translateVh = (1 - e) * 62;
      dashElRef.current.style.opacity = String(clamp01((tau - 19.0) / 0.8));
      dashElRef.current.style.transform = `perspective(1400px) translate3d(0, ${translateVh}vh, 0) rotateX(${tiltDeg}deg)`;
      const interactive = p > 0.35;
      dashElRef.current.style.pointerEvents = interactive ? "auto" : "none";
      setDashInteractive((prev) => (prev === interactive ? prev : interactive));
    }
  }, []);

  // Scramble text hooks for Hero, Section B, Section C
  const heroLine1 = useScrambleText("Every Voice. Every Idea.", heroActive, 0, 22);
  const heroLine2 = useScrambleText("Mapped in Real Time.", heroActive, 240, 24);
  const secBLine1 = useScrambleText("One Studio.", secBActive, 0, 26);
  const secBLine2 = useScrambleText("Every Voice Accounted For.", secBActive, 260, 26);
  const secCLine1 = useScrambleText("See Who Truly Influenced", secCActive, 0, 26);
  const secCLine2 = useScrambleText("The Room", secCActive, 270, 28);

  if (showAboutPage) {
    return (
      <AboutPage
        onBackHome={() => closeAboutPage(false)}
        onOpenStudio={() => {
          createMeeting(
            `New Meeting (${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })})`,
            "Ready to record real audio, import a transcript, or add turns."
          );
          closeAboutPage(true);
        }}
      />
    );
  }

  return (
    <div className="bg-[#0e0904] text-[#f5f4f7] relative">
      {/* Scroll track (18 story units × 22vh + 100vh) */}
      <div
        id="track"
        style={{ height: "calc(18 * 22vh + 100vh)" }}
        className="w-full"
      />

      {/* Fixed fullscreen stage */}
      <div id="stage" className="fixed inset-0 overflow-hidden">
        {/* WebGL2 Gold Energy Fibres background */}
        <FibreStage tauRef={tauRef} scrollSRef={scrollSRef} onTick={handleTick} />

        {/* Fixed Navigation Bar (92u tall) with subtle dark fade so scrolled text never clashes */}
        <header
          className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-5 sm:px-10"
          style={{
            height: "max(64px, calc(92 * var(--u)))",
            background: "linear-gradient(180deg, rgba(11,10,9,0.92) 0%, rgba(11,10,9,0.55) 68%, rgba(11,10,9,0) 100%)",
          }}
        >
          <button
            onClick={() => scrollToStoryUnit(0)}
            className="cursor-pointer"
            aria-label="Synnoia Home"
          >
            <SynnioLogo size={26} />
          </button>

          <nav className="hidden md:flex items-center gap-7 text-[11px] font-semibold uppercase tracking-[0.09em] text-[#f5f4f7]/75">
            <button onClick={() => openDashboardSection("home")} className="hover:text-[#e7bd64] transition cursor-pointer">
              Dashboard
            </button>
            <button onClick={() => openDashboardSection("overview")} className="hover:text-[#e7bd64] transition cursor-pointer">
              Timeline
            </button>
            <button onClick={() => openDashboardSection("influence")} className="hover:text-[#e7bd64] transition cursor-pointer">
              Influence +
            </button>
            <button onClick={() => openDashboardSection("conflicts")} className="hover:text-[#e7bd64] transition cursor-pointer">
              Conflicts
            </button>
            <button onClick={() => openDashboardSection("topics")} className="hover:text-[#e7bd64] transition cursor-pointer">
              Topics
            </button>
            <button onClick={openAboutPage} className="hover:text-[#e7bd64] transition cursor-pointer">
              About &amp; Guide
            </button>
          </nav>

          <div className="flex items-center gap-2">
            <div className="hidden sm:block">
              <InstallAppButton />
            </div>
            <button
              onClick={() => openDashboardSection("home", true)}
              className="px-4 py-2 rounded-full bg-[rgba(40,36,32,0.82)] hover:bg-[rgba(58,50,42,0.92)] border border-[#e7bd64]/20 text-[11px] font-semibold uppercase tracking-[0.09em] text-[#f5f4f7] transition cursor-pointer backdrop-blur-md"
            >
              Open Studio
            </button>
          </div>
        </header>

        {/* MOMENT 1: Hero */}
        <div
          ref={heroElRef}
          className="fixed z-20 md:right-auto md:max-w-[640px] will-change-transform hero-position hero-scrim text-readability"
        >
          <div className="eyebrow-row mb-5">
            <span className="eyebrow-ring" />
            <span>Meeting Intelligence</span>
          </div>
          <h1
            className="font-normal tracking-[-0.022em] leading-[1.08] text-[#f5f4f7] min-h-[2.2em]"
            style={{ fontSize: "clamp(28px, calc(50 * var(--u)), 54px)" }}
          >
            <span className="block">{heroLine1.display || "Every Voice. Every Idea."}</span>
            <span className="block text-[#f7e6c4]">{heroLine2.display || "Mapped in Real Time."}</span>
          </h1>
          <p
            className="hero-para-in mt-4 text-[#f5f4f7]/78 leading-relaxed max-w-[490px] w-full"
            style={{ fontSize: "clamp(13.5px, calc(16 * var(--u)), 16.5px)" }}
          >
            Record real meetings with unlimited participants, rename and merge
            voices freely, detect conflicts, track topic shifts, and discover
            whose ideas truly influenced the room — all live, with zero API keys
            required.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              onClick={() => {
                openDashboardSection("home");
                setAutoStartSignal((n) => n + 1);
              }}
              className="cta-wipe-in inline-flex items-center gap-2.5 pl-5 pr-2 py-2 rounded-full bg-[#f5f4f7] text-[#0e0904] text-xs font-semibold uppercase tracking-[0.09em] hover:bg-[#f7e6c4] transition cursor-pointer shadow-lg shadow-black/40"
            >
              Start Recording
              <span className="w-7 h-7 rounded-full gold-gradient-bg flex items-center justify-center text-[#0e0904]">
                <Plus className="w-4 h-4" />
              </span>
            </button>
            <button
              onClick={() => {
                openDashboardSection("home");
                playDemo(1.0);
              }}
              className="hero-btn2-in inline-flex items-center px-5 py-3 rounded-full bg-[rgba(40,36,32,0.82)] hover:bg-[rgba(58,50,42,0.92)] border border-[#e7bd64]/20 text-xs font-semibold uppercase tracking-[0.09em] text-[#f5f4f7] transition cursor-pointer backdrop-blur-md"
            >
              Live 20-Speaker Demo
            </button>
          </div>
          <div className="mt-8 text-[11px] uppercase tracking-[0.2em] text-[#f5f4f7]/35">
            Scroll to explore the story ↓
          </div>
        </div>

        {/* MOMENT 2: Section B (About the Platform) */}
        <div
          ref={secBElRef}
          className="fixed z-20 md:right-auto md:max-w-[540px] opacity-0 pointer-events-none will-change-transform secb-position hero-scrim text-readability"
        >
          <div className="eyebrow-row mb-4">
            <span className="eyebrow-ring" />
            <span>About the Platform</span>
          </div>
          <h2
            className="font-normal tracking-[-0.022em] leading-[1.1] text-[#f5f4f7]"
            style={{ fontSize: "clamp(26px, calc(38 * var(--u)), 44px)" }}
          >
            <span className="block">{secBLine1.display || "One Studio."}</span>
            <span className="block text-[#f7e6c4]">{secBLine2.display || "Every Voice Accounted For."}</span>
          </h2>
          <p
            className="mt-4 text-[#f5f4f7]/78 leading-relaxed max-w-[440px]"
            style={{ fontSize: "clamp(14px, calc(15 * var(--u)), 16px)" }}
          >
            Synnoia separates voices, records exact speaking order, flags
            disagreements, and traces how ideas evolve into final decisions —
            built for live meetings and uploaded audio alike.
          </p>
        </div>

        {/* MOMENT 3: Section C (Centered under the twisting hourglass) */}
        <div
          ref={secCElRef}
          className="fixed z-20 left-1/2 w-[90%] max-w-[680px] text-center opacity-0 pointer-events-none will-change-transform hero-scrim text-readability"
          style={{ top: "50%", marginTop: "calc(128 * var(--u))" }}
        >
          <div className="eyebrow-row justify-center mb-3">
            <span className="eyebrow-ring" />
            <span>The Intelligence</span>
          </div>
          <h2
            className="font-normal tracking-[-0.022em] leading-[1.1] text-[#f5f4f7]"
            style={{ fontSize: "clamp(24px, calc(34 * var(--u)), 40px)" }}
          >
            <span className="block">{secCLine1.display || "See Who Truly Influenced"}</span>
            <span className="block text-[#f7e6c4]">{secCLine2.display || "The Room"}</span>
          </h2>
        </div>

        {/* MOMENT 4: Rising Product Dashboard (#151210) */}
        <div
          ref={dashElRef}
          className={`fixed inset-x-3 sm:inset-x-6 z-30 opacity-0 will-change-transform ${
            dashInteractive ? "pointer-events-auto" : "pointer-events-none"
          }`}
          style={{
            top: "max(72px, calc(96 * var(--u)))",
            transformOrigin: "top center",
          }}
        >
          {error && (
            <div className="max-w-[1280px] mx-auto mb-2 rounded-xl bg-rose-950/80 border border-rose-500/40 px-4 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          {meeting && (
            <SynnioDashboard
              meeting={meeting}
              meetings={meetings}
              system={system}
              connected={connected}
              isPlayingDemo={isPlayingDemo}
              selectedSpeakerId={selectedSpeakerId}
              selectedTopicId={selectedTopicId}
              section={dashSection}
              onChangeSection={setDashSection}
              onSelectSpeaker={setSelectedSpeakerId}
              onSelectTopic={setSelectedTopicId}
              onPlayDemo={() => playDemo(1.0)}
              onStopDemo={stopDemo}
              onLoadDemo={loadDemo}
              onOpenComposer={() => setComposerOpen(true)}
              onMeetingUpdated={setMeeting}
              autoStartSignal={autoStartSignal}
              onAddTurn={addTurn}
              onCreateMeeting={createMeeting}
              onActivateMeeting={activateMeeting}
              onDeleteMeeting={deleteMeeting}
              onImportTranscript={importTranscript}
              onUploadAudio={uploadAudio}
              onRenameSpeaker={renameSpeaker}
              onMergeSpeakers={mergeSpeakers}
              onResolveConflict={resolveConflict}
              onUpdateIdeaStatus={updateIdeaStatus}
            />
          )}
        </div>

        {/* Live Turn Composer drawer */}
        {meeting && (
          <LiveComposer
            speakers={meeting.speakers}
            open={composerOpen}
            onClose={() => setComposerOpen(false)}
            onSubmitTurn={addTurn}
          />
        )}
      </div>
    </div>
  );
}
