"use client";

import { useMemo, useSyncExternalStore } from "react";

function clockSnapshot(): string {
  const now = new Date();
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}-${now.getHours()}`;
}

function subscribeClock(onChange: () => void): () => void {
  const timer = window.setInterval(onChange, 60_000);
  return () => window.clearInterval(timer);
}

const serverNull = () => null;

export interface VisitorClock {
  year: number;
  month: number;
  day: number;
  hour: number;
}

export function useVisitorClock(): VisitorClock | null {
  const clock = useSyncExternalStore(subscribeClock, clockSnapshot, serverNull);
  return useMemo(() => {
    if (!clock) return null;
    const [year, month, day, hour] = clock.split("-").map(Number);
    return { year, month, day, hour };
  }, [clock]);
}
