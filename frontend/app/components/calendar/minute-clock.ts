"use client";

import { useSyncExternalStore } from "react";

function subscribe(everyMs: number) {
  return (onChange: () => void) => {
    const timer = window.setInterval(onChange, everyMs);
    return () => window.clearInterval(timer);
  };
}

const subscribeHalfMinute = subscribe(30_000);
export const subscribeSecond = subscribe(1000);
const currentMinute = () => Math.floor(Date.now() / 60_000);
const serverNull = () => null;

export function useMinute(precise = false): number | null {
  return useSyncExternalStore(precise ? subscribeSecond : subscribeHalfMinute, currentMinute, serverNull);
}
