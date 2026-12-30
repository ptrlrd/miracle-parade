"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";
import { keepBelowHeader } from "@/lib/keep-below-header";

const OPEN_DELAY_MS = 140;
const CARD_WIDTH = 304;
const CARD_HEIGHT = 230;
const EDGE = 8;

interface HoverCardProps {
  card: ReactNode;
  children: ReactNode;
  display?: "block" | "inline";
  className?: string;
}

export function HoverCard({ card, children, display = "block", className }: HoverCardProps) {
  const wrapper = useRef<HTMLElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [position, setPosition] = useState<CSSProperties | null>(null);

  const clear = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);

  const open = useCallback(() => {
    const rect = wrapper.current?.getBoundingClientRect();
    if (!rect) return;
    const left = Math.max(EDGE, Math.min(rect.left, window.innerWidth - CARD_WIDTH - EDGE));
    const above =
      rect.bottom + CARD_HEIGHT > window.innerHeight - EDGE && rect.top - CARD_HEIGHT > EDGE;
    setPosition(
      above
        ? { left, bottom: window.innerHeight - rect.top + EDGE }
        : { left, top: rect.bottom + EDGE },
    );
  }, []);

  const close = useCallback(() => {
    clear();
    setPosition(null);
  }, [clear]);

  useEffect(() => clear, [clear]);

  useEffect(() => {
    if (!position) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, { passive: true, capture: true });
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, { capture: true });
      window.removeEventListener("resize", close);
    };
  }, [position, close]);

  const onPointerEnter = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    clear();
    timer.current = setTimeout(open, OPEN_DELAY_MS);
  };

  const Wrapper = display === "block" ? "div" : "span";
  return (
    <Wrapper
      ref={wrapper as never}
      className={cn("max-w-full", display === "block" ? "block h-full" : "inline", className)}
      onPointerEnter={onPointerEnter}
      onPointerLeave={close}
      onFocus={(event) => {
        if (event.target.matches("a:focus-visible")) open();
        else close();
      }}
      onBlur={close}
    >
      {children}
      {position &&
        createPortal(
          <div
            ref={keepBelowHeader}
            aria-hidden
            style={{ ...position, width: CARD_WIDTH }}
            className="pointer-events-none fixed z-float hidden transition-opacity duration-150 ease-out md:block starting:opacity-0"
          >
            {card}
          </div>,
          document.body,
        )}
    </Wrapper>
  );
}
