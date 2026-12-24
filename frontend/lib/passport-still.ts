import type { Motion } from "@/app/components/model/character-scene";
import { DEFAULT_PORTRAIT_RECIPE } from "@/lib/anonymous-passport";

export const CARD_FIGURE_VIEW = { ...DEFAULT_PORTRAIT_RECIPE.view, zoom: 0.9 };
export const NEIGHBOR_FIGURE_VIEW = { ...DEFAULT_PORTRAIT_RECIPE.view, zoom: 0.95 };

export function stillMotion(motion: Motion | null): Motion | null {
  return motion ? { ...motion, clip: null, rest: null, playing: false } : null;
}

export function poseReady(status: string, motion: Motion | null): boolean {
  return status === "ready" && motion !== null && motion.clip === null && !motion.playing;
}
