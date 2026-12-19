import { DEFAULT_BACKGROUND, isBackgroundId, type PhotoBackgroundId } from "@/lib/passport-backgrounds";

export const RECIPE_VERSION = 1;
export const RECIPE_POSE = /^[A-Za-z0-9_.:-]{1,80}$/;

const LIMITS = {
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

export interface PhotoRecipe {
  v: typeof RECIPE_VERSION;
  bg: string;
  pose: string | null;
  at: number;
  view: PhotoView;
}

type Vector = readonly [number, number, number];

export interface CameraFrame {
  target: Vector;
  direction: Vector;
  distance: number;
}

export interface Fitting {
  center: Vector;
  distance: number;
}

function within(value: unknown, [low, high]: readonly [number, number]): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= low && value <= high;
}

function round(value: number): number {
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

export function readRecipe(raw: unknown): PhotoRecipe | null {
  if (typeof raw !== "object" || raw === null) return null;
  const recipe = raw as Record<string, unknown>;
  if (recipe.v !== RECIPE_VERSION) return null;
  if (typeof recipe.bg !== "string" || !/^[a-z]{2,16}$/.test(recipe.bg)) return null;
  if (recipe.pose !== null && (typeof recipe.pose !== "string" || !RECIPE_POSE.test(recipe.pose))) return null;
  if (!within(recipe.at, LIMITS.at)) return null;
  const view = readView(recipe.view);
  if (!view) return null;
  return { v: RECIPE_VERSION, bg: recipe.bg, pose: recipe.pose, at: recipe.at, view };
}

export function recipeBackground(recipe: PhotoRecipe): PhotoBackgroundId {
  return isBackgroundId(recipe.bg) ? recipe.bg : DEFAULT_BACKGROUND;
}

export function makeRecipe(input: {
  background: PhotoBackgroundId;
  pose: string | null;
  at: number | null;
  view: PhotoView;
}): PhotoRecipe | null {
  const at = input.at === null ? 0 : Math.min(Math.max(input.at, 0), LIMITS.at[1]);
  const view = readView({
    turn: round(input.view.turn),
    tilt: round(input.view.tilt),
    zoom: round(input.view.zoom),
    x: round(input.view.x),
    y: round(input.view.y),
    z: round(input.view.z),
  });
  if (!view || !Number.isFinite(at)) return null;
  const pose = input.pose && RECIPE_POSE.test(input.pose) ? input.pose : null;
  return readRecipe({ v: RECIPE_VERSION, bg: input.background, pose, at: round(at), view });
}

export function viewOf(frame: CameraFrame, fit: Fitting): PhotoView {
  const [dx, dy, dz] = frame.direction;
  const length = Math.hypot(dx, dy, dz) || 1;
  const scale = fit.distance || 1;
  return {
    turn: Math.atan2(dx, dz),
    tilt: Math.acos(Math.min(1, Math.max(-1, dy / length))),
    zoom: frame.distance / scale,
    x: (frame.target[0] - fit.center[0]) / scale,
    y: (frame.target[1] - fit.center[1]) / scale,
    z: (frame.target[2] - fit.center[2]) / scale,
  };
}

export function frameOf(view: PhotoView, fit: Fitting): CameraFrame {
  const flat = Math.sin(view.tilt);
  return {
    target: [
      fit.center[0] + view.x * fit.distance,
      fit.center[1] + view.y * fit.distance,
      fit.center[2] + view.z * fit.distance,
    ],
    direction: [flat * Math.sin(view.turn), Math.cos(view.tilt), flat * Math.cos(view.turn)],
    distance: view.zoom * fit.distance,
  };
}
