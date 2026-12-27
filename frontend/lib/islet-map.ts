import { hitAreas, squareAround, type HitArea, type Placed, type Point, type Rect } from "@/lib/voyage-hit";
import { SPOT_TYPES, type IsletMap, type IsletMarker, type SpotType } from "@/types/game-data";

export const PUZZLE_ID = "islet-puzzle";
export const MAP_MAX = 440;
export const NARROW_COLUMN = 324;
const LARGEST_SCALE = 1.6;
const TARGET_SPILL = 16;
const APART = 0;

export type MapSize = Pick<IsletMap, "size">;
export type MapGround = Pick<IsletMap, "size" | "world" | "pixelsPerUnit">;
export type WorldPoint = Pick<IsletMarker, "x" | "z">;

export interface Share {
  left: number;
  top: number;
}

const radians = (degrees: number) => (degrees * Math.PI) / 180;

function turnPoint(point: Point, degrees: number): Point {
  const cos = Math.cos(radians(degrees));
  const sin = Math.sin(radians(degrees));
  return { x: point.x * cos - point.y * sin, y: point.x * sin + point.y * cos };
}

export function turnedSize({ size }: MapSize, degrees: number): { w: number; h: number } {
  const cos = Math.abs(Math.cos(radians(degrees)));
  const sin = Math.abs(Math.sin(radians(degrees)));
  return { w: size.w * cos + size.h * sin, h: size.w * sin + size.h * cos };
}

export function shownWidth(map: MapSize, degrees: number): number {
  const { w, h } = turnedSize(map, degrees);
  return Math.round(Math.min(MAP_MAX, (MAP_MAX * w) / h, LARGEST_SCALE * w));
}

export function shareOf(map: MapGround, degrees: number, place: WorldPoint): Share {
  const { w, h } = turnedSize(map, degrees);
  const turned = turnPoint(
    {
      x: (place.x - map.world.minX) * map.pixelsPerUnit - map.size.w / 2,
      y: (map.world.maxZ - place.z) * map.pixelsPerUnit - map.size.h / 2,
    },
    degrees,
  );
  return { left: 0.5 + turned.x / w, top: 0.5 + turned.y / h };
}

const cents = (value: number) => Math.round(value * 100) / 100;

export function worldAt(map: MapGround, degrees: number, share: Share): WorldPoint {
  const { w, h } = turnedSize(map, degrees);
  const flat = turnPoint({ x: (share.left - 0.5) * w, y: (share.top - 0.5) * h }, -degrees);
  return {
    x: cents(map.world.minX + (flat.x + map.size.w / 2) / map.pixelsPerUnit),
    z: cents(map.world.maxZ - (flat.y + map.size.h / 2) / map.pixelsPerUnit),
  };
}

export function isInside({ world }: Pick<IsletMap, "world">, { x, z }: WorldPoint): boolean {
  return x >= world.minX && x <= world.maxX && z >= world.minZ && z <= world.maxZ;
}

export function kept({ world }: Pick<IsletMap, "world">, { x, z }: WorldPoint): WorldPoint {
  return {
    x: cents(Math.min(world.maxX, Math.max(world.minX, x))),
    z: cents(Math.min(world.maxZ, Math.max(world.minZ, z))),
  };
}

export function moved(map: MapGround, degrees: number, place: WorldPoint, right: number, down: number): WorldPoint {
  const step = turnPoint({ x: right, y: down }, -degrees);
  return kept(map, { x: place.x + step.x, z: place.z - step.y });
}

const POSITIONS = [
  ["upperLeft", "top", "upperRight"],
  ["left", "middle", "right"],
  ["lowerLeft", "bottom", "lowerRight"],
] as const;
export type MapPosition = (typeof POSITIONS)[number][number];

const third = (share: number) => Math.min(2, Math.max(0, Math.floor(share * 3)));

export function positionAt({ left, top }: Share): MapPosition {
  return POSITIONS[third(top)][third(left)];
}

export function positionOf(map: MapGround, degrees: number, place: WorldPoint): MapPosition {
  return positionAt(shareOf(map, degrees, place));
}

const OFF_CENTER = 0.1;
const CENTER: Share = { left: 0.5, top: 0.5 };
export type MapNudge = "toLeft" | "toRight" | "higher" | "lower";

export interface MapPlace {
  position: MapPosition;
  nudge?: MapNudge;
}

function nudgeFrom(from: Share, { left, top }: Share): MapNudge {
  const [across, down] = [left - from.left, top - from.top];
  if (Math.abs(across) >= Math.abs(down)) return across < 0 ? "toLeft" : "toRight";
  return down < 0 ? "higher" : "lower";
}

function middleOf(shares: readonly Share[]): Share {
  const between = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2;
  return { left: between(shares.map(({ left }) => left)), top: between(shares.map(({ top }) => top)) };
}

export function placeAmong(at: Share, everywhere: readonly Share[]): MapPlace {
  const position = positionAt(at);
  const near = everywhere.filter((other) => positionAt(other) === position);
  if (near.length > 1) return { position, nudge: nudgeFrom(middleOf(near), at) };
  const off = Math.max(Math.abs(at.left - CENTER.left), Math.abs(at.top - CENTER.top));
  return position === "middle" && off > OFF_CENTER ? { position, nudge: nudgeFrom(CENTER, at) } : { position };
}

const LIST_ORDER: readonly SpotType[] = ["star", "chest", "neighbor", "puzzle"];

export function orderedSpots<S extends IsletMarker>(
  map: MapGround,
  degrees: number,
  spots: readonly S[],
  placeOf: (spot: S) => Share = (spot) => shareOf(map, degrees, spot),
): S[] {
  const at = new Map(spots.map((spot) => [spot, placeOf(spot)]));
  return [...spots].sort((a, b) => {
    const [one, two] = [at.get(a) as Share, at.get(b) as Share];
    return LIST_ORDER.indexOf(a.type) - LIST_ORDER.indexOf(b.type) || one.top - two.top || one.left - two.left;
  });
}

function clampedTo(rect: Rect, width: number): Rect {
  return {
    ...rect,
    left: Math.max(-TARGET_SPILL, rect.left),
    right: Math.min(width + TARGET_SPILL, rect.right),
  };
}

export function needsHelp({ type, spoiler }: Pick<IsletMarker, "type" | "spoiler">): boolean {
  return type === "puzzle" || spoiler === true;
}

export function spotTargets(
  spots: readonly { id: string; at: Share }[],
  width: number,
  height: number,
): Map<string, HitArea> {
  const placed = spots.map(({ id, at }): Placed => {
    const center = { x: at.left * width, y: at.top * height };
    const icon = squareAround(center, 1);
    return { id, text: "", x: at.left, y: at.top, rise: 0, center, side: "below", label: icon, icon };
  });
  return new Map(hitAreas(placed, APART).map((area) => [area.key, { ...area, rect: clampedTo(area.rect, width) }]));
}

export function countOf(spots: readonly Pick<IsletMarker, "type">[], type: SpotType): number {
  return spots.filter((spot) => spot.type === type).length;
}

export function isSpotType(value: string): value is SpotType {
  return (SPOT_TYPES as readonly string[]).includes(value);
}
