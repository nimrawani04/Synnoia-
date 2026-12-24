import React, { useEffect, useState } from "react";
import { Download, CheckCircle2 } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface InstallAppButtonProps {
  className?: string;
  label?: string;
}

/**
 * Cross-platform PWA Install button for Laptop (Windows/macOS Chrome/Edge),
 * Android Chrome, and iOS Safari (with helpful Add to Home Screen instructions).
 */
export const InstallAppButton: React.FC<InstallAppButtonProps> = ({
  className = "",
  label = "Install App",
}) => {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [hint, setHint] = useState<string | null>(null);

  useEffect(() => {
    const isStandalone =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    if (isStandalone) {
      setInstalled(true);
      return;
    }

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[11px] font-semibold text-emerald-300 ${className}`}
      >
        <CheckCircle2 className="w-3.5 h-3.5" /> Installed
      </span>
    );
  }

  const handleClick = async () => {
    if (deferred) {
      await deferred.prompt();
      const choice = await deferred.userChoice;
      if (choice.outcome === "accepted") setInstalled(true);
      setDeferred(null);
      return;
    }
    const ua = navigator.userAgent.toLowerCase();
    if (/iphone|ipad|ipod/.test(ua)) {
      setHint("On iPhone/iPad: tap Share (↑) in Safari → 'Add to Home Screen'.");
    } else if (/android/.test(ua)) {
      setHint("On Android: tap browser menu (⋮) → 'Install app' or 'Add to Home screen'.");
    } else {
      setHint("On Laptop/Desktop: click the Install icon (⊕) in your Chrome or Edge address bar.");
    }
    window.setTimeout(() => setHint(null), 6500);
  };

  return (
    <div className="relative inline-flex flex-col items-end">
      <button
        onClick={handleClick}
        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#e7bd64]/16 hover:bg-[#e7bd64]/28 border border-[#e7bd64]/35 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#f7e6c4] transition cursor-pointer ${className}`}
      >
        <Download className="w-3.5 h-3.5" />
        {label}
      </button>
      {hint && (
        <div className="absolute right-0 top-full mt-2 w-72 z-50 rounded-xl bg-[#1b1612] border border-[#e7bd64]/35 px-3.5 py-2.5 text-[11px] text-[#f5f4f7] shadow-2xl">
          {hint}
        </div>
      )}
    </div>
  );
};
