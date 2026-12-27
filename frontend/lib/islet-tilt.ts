import { BADGE_GAP, MAP_MAX, NARROW_COLUMN, spread, type Share, type WorldPoint } from "@/lib/islet-map";
import type { Point } from "@/lib/voyage-hit";
import type { TiltedIsletMap } from "@/types/game-data";

export const SPOT_RISE = { seen: 32, behind: 48 } as const;
export const BADGE_RISE = { seen: 18, behind: 32 } as const;
const HEAD_ROOM = 20;
const CLIMB = 0.02;
const CLEARANCE = 0.03;
const FIRST_LETTER = "a".charCodeAt(0);

export interface TiltedPlace {
  at: Share;
  behind: boolean;
}

export type TiltedShape = Pick<TiltedIsletMap, "size">;

function readRow(row: string, heights: readonly number[]): (number | null)[] {
  return [...row.matchAll(/(\d*)([a-z.])/g)].flatMap(([, count, mark]) =>
    Array<number | null>(Number(count || 1)).fill(
      mark === "." ? null : heights[mark.charCodeAt(0) - FIRST_LETTER],
    ),
  );
}

export function tiltedPlaces({ left, top, sight, ground }: TiltedIsletMap): (place: WorldPoint) => TiltedPlace {
  const rows = ground.rows.map((row) => readRow(row, ground.heights));
  const summit = Math.max(...ground.heights);
  const heightAt = (x: number, z: number) =>
    rows[Math.floor((z - ground.minZ) / ground.cell)]?.[Math.floor((x - ground.minX) / ground.cell)] ?? null;

  function isBehind(x: number, y: number, z: number): boolean {
    for (let climb = CLIMB; y + climb < summit; climb += CLIMB) {
      const height = heightAt(x + sight.x * climb, z + sight.z * climb);
      if (height !== null && height > y + climb + CLEARANCE) return true;
    }
    return false;
  }

  return ({ x, z }) => {
    const y = heightAt(x, z) ?? 0;
    return {
      at: { left: left.x * x + left.z * z + left.at, top: top.x * x + top.y * y + top.z * z + top.at },
      behind: isBehind(x, y, z),
    };
  };
}

export function tiltedWidth({ size }: TiltedShape): number {
  return Math.round(Math.min(MAP_MAX, (MAP_MAX * size.w) / size.h));
}

function narrowBox(shape: TiltedShape) {
  const width = Math.min(NARROW_COLUMN, tiltedWidth(shape));
  return { width, height: (width * shape.size.h) / shape.size.w };
}

const riseOf = (rises: typeof SPOT_RISE | typeof BADGE_RISE, { behind }: TiltedPlace) =>
  behind ? rises.behind : rises.seen;

export function badgeHeads(shape: TiltedShape, places: readonly TiltedPlace[]): Point[] {
  const { width, height } = narrowBox(shape);
  const feet = places.map(({ at }) => ({ x: at.left * width, y: at.top * height }));
  const heads = feet.map(({ x, y }, index) => ({ x, y: y - riseOf(BADGE_RISE, places[index]) }));
  return spread(heads, BADGE_GAP).map(({ x, y }, index) => ({
    x: Math.round(x - feet[index].x),
    y: Math.round(y - feet[index].y),
  }));
}

export function headOf(place: TiltedPlace, height: number): Share {
  return { left: place.at.left, top: place.at.top - riseOf(SPOT_RISE, place) / height };
}

export function headRoom(shape: TiltedShape, spots: readonly TiltedPlace[], badges: readonly TiltedPlace[]): number {
  const { height } = narrowBox(shape);
  const needed = (rises: typeof SPOT_RISE | typeof BADGE_RISE) => (place: TiltedPlace) =>
    riseOf(rises, place) + HEAD_ROOM - place.at.top * height;
  return Math.ceil(Math.max(0, ...spots.map(needed(SPOT_RISE)), ...badges.map(needed(BADGE_RISE))));
}
