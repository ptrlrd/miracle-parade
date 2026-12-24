export const LIMITS = {
  turn: [-7, 7],
  tilt: [0, 3.2],
  zoom: [0.05, 5],
  x: [-10, 10],
  y: [-10, 10],
  z: [-10, 10],
  at: [0, 600],
} as const;

export interface PhotoView {
  turn: number;
  tilt: number;
  zoom: number;
  x: number;
  y: number;
  z: number;
}

export function within(value: unknown, [low, high]: readonly [number, number]): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= low && value <= high;
}

export function round(value: number): number {
  return Math.round(value * 1e5) / 1e5;
}

export function readView(raw: unknown): PhotoView | null {
  if (typeof raw !== "object" || raw === null) return null;
  const view = raw as Record<string, unknown>;
  const { turn, tilt, zoom, x, y, z } = view;
  if (
    !within(turn, LIMITS.turn) ||
    !within(tilt, LIMITS.tilt) ||
    !within(zoom, LIMITS.zoom) ||
    !within(x, LIMITS.x) ||
    !within(y, LIMITS.y) ||
    !within(z, LIMITS.z)
  ) {
    return null;
  }
  return { turn, tilt, zoom, x, y, z };
}
