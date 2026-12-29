import { LIMITS, readView, round, within, type PhotoView } from "@/lib/photo-view";
import { NEIGHBOR_FIGURE_VIEW } from "@/lib/passport-still";
import { NEIGHBOR_STUDIO_CLOSENESS, NEIGHBOR_STUDIO_FRAMING, PLAYER_FRAMING } from "@/lib/stage-framing";

const DEGREE = Math.PI / 180;
const UNMOVED = { angle: 0.04, offset: 0.03, zoom: 0.03 };
const PAN_LIMIT = 0.6;
const PORTRAIT_SCALE = NEIGHBOR_FIGURE_VIEW.zoom;

function clamp(value: number, [low, high]: readonly [number, number]): number {
  return Math.min(Math.max(value, low), high);
}

function clampPan(value: number): number {
  return Math.min(Math.max(value, -PAN_LIMIT), PAN_LIMIT);
}

function stageDistance(neighbor: boolean): number {
  return neighbor ? NEIGHBOR_STUDIO_CLOSENESS : 1;
}

export function isUnmovedStageView(view: PhotoView, neighbor = false): boolean {
  const { turn, tilt } = neighbor ? NEIGHBOR_STUDIO_FRAMING : PLAYER_FRAMING;
  return (
    Math.abs(view.turn - turn * DEGREE) < UNMOVED.angle &&
    Math.abs(view.tilt - (90 - tilt) * DEGREE) < UNMOVED.angle &&
    Math.abs(view.zoom - 1) < UNMOVED.zoom &&
    Math.abs(view.x) < UNMOVED.offset &&
    Math.abs(view.y) < UNMOVED.offset &&
    Math.abs(view.z) < UNMOVED.offset
  );
}

export function portraitViewOf(stage: PhotoView | null, neighbor = false): PhotoView {
  if (!stage || isUnmovedStageView(stage, neighbor)) return NEIGHBOR_FIGURE_VIEW;
  const distance = stageDistance(neighbor);
  return {
    turn: round(stage.turn),
    tilt: round(stage.tilt),
    zoom: round(clamp(stage.zoom * distance * PORTRAIT_SCALE, LIMITS.zoom)),
    x: round(clampPan(stage.x * distance)),
    y: round(clampPan(stage.y * distance)),
    z: round(clampPan(stage.z * distance)),
  };
}

export function stageViewOf(portrait: PhotoView, neighbor = false): PhotoView {
  const distance = stageDistance(neighbor);
  return {
    ...portrait,
    zoom: round(clamp(portrait.zoom / PORTRAIT_SCALE / distance, LIMITS.zoom)),
    x: round(portrait.x / distance),
    y: round(portrait.y / distance),
    z: round(portrait.z / distance),
  };
}

export function readMoment(raw: unknown): number | null {
  return within(raw, LIMITS.at) ? round(raw) : null;
}

export function viewParam(view: PhotoView): string {
  return [view.turn, view.tilt, view.zoom, view.x, view.y, view.z].map((part) => round(part)).join(",");
}

export function readViewParam(text: string | null | undefined): PhotoView | null {
  if (!text) return null;
  const parts = text.split(",").map(Number);
  if (parts.length !== 6) return null;
  const [turn, tilt, zoom, x, y, z] = parts;
  return readView({ turn, tilt, zoom, x, y, z });
}
