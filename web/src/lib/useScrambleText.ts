import { useEffect, useState } from "react";

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/+-·";

/**
 * Left-to-right glyph scramble reveal matching the Energy Fibres brief:
 * - Resolves each character left-to-right every ~28 ms
 * - Respects prefers-reduced-motion (shows final text immediately)
 */
export function useScrambleText(
  text: string,
  active: boolean,
  delayMs = 0,
  charStepMs = 28
): { display: string; resolvedCount: number } {
  const [resolvedCount, setResolvedCount] = useState(0);
  const [display, setDisplay] = useState(active ? "" : text);

  useEffect(() => {
    if (!active) {
      setResolvedCount(0);
      return;
    }
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setResolvedCount(text.length);
      setDisplay(text);
      return;
    }

    let rafId = 0;
    let startTs = 0;
    const tick = (now: number) => {
      if (!startTs) startTs = now;
      const elapsed = now - startTs - delayMs;
      if (elapsed < 0) {
        setDisplay("");
        setResolvedCount(0);
        rafId = requestAnimationFrame(tick);
        return;
      }
      const done = Math.min(text.length, Math.floor(elapsed / charStepMs));
      let out = "";
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (ch === " " || ch === "\n" || ch === "." || i < done) {
          out += ch;
        } else if (i < done + 5) {
          out += GLYPHS[(Math.floor(elapsed / 35) + i * 7) % GLYPHS.length];
        } else {
          out += " ";
        }
      }
      setResolvedCount(done);
      setDisplay(out);
      if (done < text.length) {
        rafId = requestAnimationFrame(tick);
      } else {
        setDisplay(text);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [text, active, delayMs, charStepMs]);

  return { display: active ? display : "", resolvedCount };
}
