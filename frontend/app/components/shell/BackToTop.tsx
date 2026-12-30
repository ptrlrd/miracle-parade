"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp } from "lucide-react";
import { useShellStrings } from "./strings";

const LONG_PAGE_SCREENS = 8;
const SHOW_AFTER_SCREENS = 1.5;
const IDLE_MS = 3000;
const UP_THRESHOLD = 6;

export default function BackToTop() {
  const s = useShellStrings();
  const [shown, setShown] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let frame = 0;
    let idle = 0;
    let last = window.scrollY;
    const eligible = () => {
      const screen = window.innerHeight;
      return (
        document.documentElement.scrollHeight > screen * LONG_PAGE_SCREENS &&
        window.scrollY > screen * SHOW_AFTER_SCREENS
      );
    };
    const measure = () => {
      frame = 0;
      const y = window.scrollY;
      const delta = y - last;
      last = y;
      if (!eligible()) {
        setShown(false);
        return;
      }
      if (delta < -UP_THRESHOLD) {
        setShown(true);
        window.clearTimeout(idle);
        idle = window.setTimeout(() => {
          if (document.activeElement !== button.current) setShown(false);
        }, IDLE_MS);
      } else if (delta > UP_THRESHOLD) {
        window.clearTimeout(idle);
        if (document.activeElement !== button.current) setShown(false);
      }
    };
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.clearTimeout(idle);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
    };
  }, []);

  if (!shown) return null;
  return (
    <button
      ref={button}
      type="button"
      aria-label={s.backToTop}
      onClick={() => {
        window.scrollTo({ top: 0, behavior: "instant" });
        document.getElementById("main-content")?.focus({ preventScroll: true });
        setShown(false);
      }}
      className="fixed right-0 bottom-[calc(var(--spacing-tabbar)+env(safe-area-inset-bottom)+0.5rem)] z-bar cook-lift-back grid size-11 cursor-pointer place-items-center text-ink lg:hidden"
    >
      <span className="grid size-9 place-items-center rounded-full border-2 border-line-strong bg-sheet">
        <ArrowUp aria-hidden className="size-4" strokeWidth={2.6} />
      </span>
    </button>
  );
}
