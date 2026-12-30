import type { Look } from "@/lib/character";
import type { DressCharacter } from "@/lib/dress-characters";
import { DEFAULT_BACKGROUND, isBackgroundId, type PhotoBackgroundId } from "@/lib/passport-backgrounds";
import { LIMITS, readView, round, within, type PhotoView } from "@/lib/photo-view";
import { readNeighborPortrait, type NeighborPortrait } from "@/lib/passport-neighbor";

export { readView, type PhotoView };
export const RECIPE_VERSION = 1;
export const RECIPE_POSE = /^[A-Za-z0-9_.:-]{1,80}$/;



export interface PhotoRecipe {
  v: typeof RECIPE_VERSION;
  bg: string;
  pose: string | null;
  at: number;
  view: PhotoView;
  who?: string;
  look?: Look;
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

export function readRecipe(raw: unknown, offered: readonly DressCharacter[]): PhotoRecipe | null {
  if (typeof raw !== "object" || raw === null) return null;
  const recipe = raw as Record<string, unknown>;
  if (recipe.v !== RECIPE_VERSION) return null;
  if (typeof recipe.bg !== "string" || !/^[a-z]{2,16}$/.test(recipe.bg)) return null;
  if (recipe.pose !== null && (typeof recipe.pose !== "string" || !RECIPE_POSE.test(recipe.pose))) return null;
  if (!within(recipe.at, LIMITS.at)) return null;
  const view = readView(recipe.view);
  if (!view) return null;
  const base: PhotoRecipe = { v: RECIPE_VERSION, bg: recipe.bg, pose: recipe.pose, at: recipe.at, view };
  if (recipe.who === undefined && recipe.look === undefined) return base;
  const neighbor = readNeighborPortrait({ who: recipe.who, look: recipe.look, pose: null }, offered);
  return neighbor ? { ...base, who: neighbor.who, look: neighbor.look } : null;
}

export function recipeNeighbor(recipe: PhotoRecipe | null): NeighborPortrait | null {
  return recipe?.who && recipe.look ? { who: recipe.who, look: recipe.look, pose: recipe.pose, view: recipe.view, at: recipe.at } : null;
}

export function recipeBackground(recipe: PhotoRecipe): PhotoBackgroundId {
  return isBackgroundId(recipe.bg) ? recipe.bg : DEFAULT_BACKGROUND;
}

interface RecipeInput {
  background: PhotoBackgroundId;
  pose: string | null;
  at: number | null;
  view: PhotoView;
  neighbor?: { who: string; look: Look } | null;
  offered: readonly DressCharacter[];
}

export function makeRecipe(input: RecipeInput): PhotoRecipe | null {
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
  const raw = {
    v: RECIPE_VERSION,
    bg: input.background,
    pose,
    at: round(at),
    view,
    ...(input.neighbor ? { who: input.neighbor.who, look: input.neighbor.look } : {}),
  };
  return readRecipe(raw, input.offered);
}

export function recipeToSave({ view, ...input }: Omit<RecipeInput, "view"> & { view: PhotoView | null }): PhotoRecipe | null {
  const recipe = view ? makeRecipe({ ...input, view }) : null;
  if (input.neighbor && !recipe) throw new Error("A Neighbor's photo needs its recipe.");
  return recipe;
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
