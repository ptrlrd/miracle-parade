"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { focusOn } from "@/app/components/ui/InPageLinks";
import { hashOf, shownElementById } from "@/lib/hash";
import { HANDS_ON_EVENTS, LOOK_EVERY_MS, nextMove, noteSiteNavigation, type Landing } from "@/lib/hash-arrival";

function picturesAboveLoad(target: HTMLElement): boolean {
  return [...document.images].some(
    (picture) =>
      !picture.complete &&
      picture.loading !== "lazy" &&
      Boolean(target.compareDocumentPosition(picture) & Node.DOCUMENT_POSITION_PRECEDING),
  );
}

const topOf = (target: HTMLElement) => target.getBoundingClientRect().top + window.scrollY;

function land(id: string): () => void {
  const startedAt = performance.now();
  let landing: Landing | null = null;

  const look = () => {
    const target = shownElementById(id);
    const shown = target && target.getClientRects().length > 0 ? target : null;
    const now = performance.now();
    const targetTop = shown && topOf(shown);
    const picturesLoading = shown !== null && picturesAboveLoad(shown);
    const move = nextMove(startedAt, landing, { now, scrollY: window.scrollY, targetTop, picturesLoading });
    if (move === "stop") stop();
    if (move !== "align" || !shown || targetTop === null) return;
    shown.scrollIntoView({ behavior: "instant", block: "start" });
    if (!landing) focusOn(shown);
    const moved = !landing || Math.abs(landing.targetTop - targetTop) > 1;
    landing = { movedAt: moved || !landing ? now : landing.movedAt, scrollY: window.scrollY, targetTop: topOf(shown) };
  };

  const timer = window.setInterval(look, LOOK_EVERY_MS);
  const stop = () => {
    window.clearInterval(timer);
    for (const name of HANDS_ON_EVENTS) window.removeEventListener(name, stop);
  };
  for (const name of HANDS_ON_EVENTS) window.addEventListener(name, stop, { passive: true });
  if (!shownElementById(id)) window.scrollTo({ top: 0, behavior: "instant" });
  look();
  return stop;
}

export function HashArrival() {
  const pathname = usePathname();
  const seen = useRef<string | null>(null);
  const wentBackTo = useRef("");

  useEffect(() => {
    const onTraverse = () => {
      wentBackTo.current = window.location.href;
    };
    window.addEventListener("popstate", onTraverse);
    return () => window.removeEventListener("popstate", onTraverse);
  }, []);

  useEffect(() => {
    if (seen.current === pathname) return;
    const firstPage = seen.current === null;
    seen.current = pathname;
    if (firstPage) return;
    noteSiteNavigation();
    const wentBack = wentBackTo.current === window.location.href;
    wentBackTo.current = "";
    const id = hashOf(window.location.hash);
    if (wentBack || !id) return;
    return land(id);
  }, [pathname]);

  return null;
}
