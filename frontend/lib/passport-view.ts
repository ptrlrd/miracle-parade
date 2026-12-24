import { LIMITS, readView, round, within, type PhotoView } from "@/lib/photo-view";
import { NEIGHBOR_FIGURE_VIEW } from "@/lib/passport-still";

const DEGREE = Math.PI / 180;
const STAGE_DEFAULT = { turn: 16 * DEGREE, tilt: 86 * DEGREE };
const UNMOVED = { angle: 0.04, offset: 0.03, zoom: 0.03 };
const PAN_LIMIT = 0.6;
const PORTRAIT_SCALE = NEIGHBOR_FIGURE_VIEW.zoom;

function clamp(value: number, [low, high]: readonly [number, number]): number {
  return Math.min(Math.max(value, low), high);
}

function clampPan(value: number): number {
  return Math.min(Math.max(value, -PAN_LIMIT), PAN_LIMIT);
}

export function isUnmovedStageView(view: PhotoView): boolean {
  return (
    Math.abs(view.turn - STAGE_DEFAULT.turn) < UNMOVED.angle &&
    Math.abs(view.tilt - STAGE_DEFAULT.tilt) < UNMOVED.angle &&
    Math.abs(view.zoom - 1) < UNMOVED.zoom &&
    Math.abs(view.x) < UNMOVED.offset &&
    Math.abs(view.y) < UNMOVED.offset &&
    Math.abs(view.z) < UNMOVED.offset
  );
}

export function portraitViewOf(stage: PhotoView | null): PhotoView {
  if (!stage || isUnmovedStageView(stage)) return NEIGHBOR_FIGURE_VIEW;
  return {
    turn: round(stage.turn),
    tilt: round(stage.tilt),
    zoom: round(clamp(stage.zoom * PORTRAIT_SCALE, LIMITS.zoom)),
    x: round(clampPan(stage.x)),
    y: round(clampPan(stage.y)),
    z: round(clampPan(stage.z)),
  };
}

export function stageViewOf(portrait: PhotoView): PhotoView {
  return { ...portrait, zoom: round(clamp(portrait.zoom / PORTRAIT_SCALE, LIMITS.zoom)) };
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
