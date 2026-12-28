"use client";

import { useEffect } from "react";
import { hashOf } from "@/lib/hash";

const STEP_MS = 100;
const SETTLE_STEPS = 8;
const GIVE_UP_STEPS = 30;

export function HashSettle() {
  useEffect(() => {
    const id = hashOf(window.location.hash);
    if (!id) return;
    let steps = 0;
    let landed = 0;
    const stop = () => {
      window.clearInterval(timer);
      for (const name of ["wheel", "touchstart", "keydown"]) window.removeEventListener(name, stop);
    };
    const timer = window.setInterval(() => {
      steps += 1;
      const target = document.getElementById(id);
      if (target) {
        target.scrollIntoView();
        landed += 1;
      }
      if (landed >= SETTLE_STEPS || steps >= GIVE_UP_STEPS) stop();
    }, STEP_MS);
    for (const name of ["wheel", "touchstart", "keydown"]) window.addEventListener(name, stop, { passive: true });
    return stop;
  }, []);
  return null;
}
