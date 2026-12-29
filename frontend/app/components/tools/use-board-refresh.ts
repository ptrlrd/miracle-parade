"use client";

import { useEffect, useEffectEvent, useState } from "react";
import type { MarketBoardData } from "@/lib/editor-api";
import { nextEnd, refreshAfter } from "@/lib/market-live";

const SPREAD_MS = 4_000;
const LONGEST_TIMER_MS = 86_400_000;

export interface HeldBoard {
  data: MarketBoardData;
  skew: number;
  failed: boolean;
  quietReads: number;
}

export function useBoardRefresh(board: HeldBoard | null, reload: () => void): number {
  const [endedAt, setEndedAt] = useState(0);
  const refresh = useEffectEvent(reload);

  useEffect(() => {
    if (!board) return;
    const nowMs = Date.now() + board.skew;
    const untilEnd = nextEnd(board.data, nowMs) - nowMs;
    const whenSeen = () => {
      if (document.hidden) document.addEventListener("visibilitychange", whenSeen, { once: true });
      else refresh();
    };
    const wait = refreshAfter(board, nowMs);
    const timers = [
      untilEnd < LONGEST_TIMER_MS && window.setTimeout(() => setEndedAt(Date.now()), untilEnd + 1),
      wait < LONGEST_TIMER_MS && window.setTimeout(whenSeen, wait + 1_000 + Math.random() * SPREAD_MS),
    ];
    return () => {
      timers.forEach((timer) => timer !== false && window.clearTimeout(timer));
      document.removeEventListener("visibilitychange", whenSeen);
    };
  }, [board]);

  return endedAt;
}
