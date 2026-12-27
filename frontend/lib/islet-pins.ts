import type { Share } from "@/lib/islet-map";
import { overlapArea, squareAround, type Point, type Rect } from "@/lib/voyage-hit";

export const BADGE_SIZE = 24;
export const NUMBER_AT: Point = { x: 14, y: -13.5 };
const PIN_REACH = 19;
const NUMBER_REACH = 22;
const FOOT_SIZE = 10;
const HEAD_ROOM = 22;
const SHORTEST = 28;
const LONGEST = 100;
const LENGTH_STEP = 6;
const DIRECTIONS = 24;
const PASSES = 3;
const PIN_WEIGHT = 40;
const BADGE_WEIGHT = 12;
const FOOT_WEIGHT = 0.1;
const OUTSIDE_WEIGHT = 40;
const HANGING_WEIGHT = 4;
const LOWEST_ABOVE = 8;
const CROSSING_COST = 80;
const STALK_START = 0.25;

export interface Pin {
  id: string;
  foot: Share;
  rise: number;
}

export interface PinSpace {
  width: number;
  height: number;
  headRoom: number;
  numbered: boolean;
  badges: readonly Point[];
}

const add = (from: Point, to: Point): Point => ({ x: from.x + to.x, y: from.y + to.y });

export function pinRect({ x, y }: Point, numbered: boolean): Rect {
  const reach = numbered ? NUMBER_REACH : PIN_REACH;
  return { left: x - PIN_REACH, top: y - reach, right: x + reach, bottom: y + PIN_REACH };
}

export const badgeRect = (center: Point): Rect => squareAround(center, BADGE_SIZE);

const along = (from: Point, to: Point, share: number): Point => ({
  x: from.x + (to.x - from.x) * share,
  y: from.y + (to.y - from.y) * share,
});

function crosses([a, b]: readonly Point[], [c, d]: readonly Point[]): boolean {
  const side = (from: Point, to: Point, point: Point) =>
    Math.sign((to.x - from.x) * (point.y - from.y) - (to.y - from.y) * (point.x - from.x));
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

const diagonals = ({ left, top, right, bottom }: Rect): Point[][] => [
  [{ x: left, y: top }, { x: right, y: bottom }],
  [{ x: right, y: top }, { x: left, y: bottom }],
];

const REACHES: readonly Point[] = Array.from(
  { length: Math.floor((LONGEST - SHORTEST) / LENGTH_STEP) + 1 },
  (_, step) => SHORTEST + step * LENGTH_STEP,
).flatMap((length) =>
  Array.from({ length: DIRECTIONS }, (_, turn) => {
    const angle = (turn / DIRECTIONS) * 2 * Math.PI;
    return { x: Math.round(Math.sin(angle) * length), y: Math.round(-Math.cos(angle) * length) };
  }),
);

export function clearHeads(settled: readonly Pin[], joining: readonly Pin[], space: PinSpace): Map<string, Point> {
  const { width, height, headRoom, numbered, badges } = space;
  const footOf = ({ foot }: Pin): Point => ({ x: foot.left * width, y: foot.top * height });
  const blocked = badges.map(badgeRect);
  const heads = new Map<string, Point>();
  const everyone = [...settled, ...joining];

  function cost(pin: Pin, head: Point, others: readonly Pin[], limit: number): number {
    const at = add(footOf(pin), head);
    const rect = pinRect(at, numbered);
    const ceiling = Math.min(HEAD_ROOM - headRoom, footOf(pin).y - pin.rise);
    const outside =
      Math.max(0, -at.x) + Math.max(0, at.x - width) + Math.max(0, ceiling - at.y) + Math.max(0, at.y - height);
    const hanging = pin.rise > 0 ? Math.max(0, head.y + LOWEST_ABOVE) : 0;
    let total = Math.hypot(head.x, head.y + pin.rise) + OUTSIDE_WEIGHT * outside + HANGING_WEIGHT * hanging;
    if (total >= limit) return total;
    for (const badge of blocked) total += BADGE_WEIGHT * overlapArea(rect, badge);
    for (const other of others) {
      const place = heads.get(other.id);
      if (place) {
        const theirs = add(footOf(other), place);
        const theirRect = pinRect(theirs, numbered);
        const [stalk, theirStalk] = [
          [along(footOf(pin), at, STALK_START), at],
          [along(footOf(other), theirs, STALK_START), theirs],
        ];
        total += PIN_WEIGHT * overlapArea(rect, theirRect);
        if (
          crosses(stalk, theirStalk) ||
          diagonals(theirRect).some((line) => crosses(stalk, line)) ||
          diagonals(rect).some((line) => crosses(theirStalk, line))
        )
          total += CROSSING_COST;
      }
      total += FOOT_WEIGHT * overlapArea(rect, squareAround(footOf(other), FOOT_SIZE));
    }
    return total;
  }

  function settle(pins: readonly Pin[], around: readonly Pin[]) {
    for (let pass = 0; pass < PASSES; pass += 1) {
      for (const pin of pins) {
        const others = around.filter((other) => other !== pin);
        const upright = { x: 0, y: -pin.rise };
        let best = heads.get(pin.id) ?? upright;
        let least = cost(pin, best, others, Infinity);
        for (const head of [upright, ...REACHES]) {
          const price = cost(pin, head, others, least);
          if (price < least) [best, least] = [head, price];
        }
        heads.set(pin.id, best);
      }
    }
  }

  settle(settled, settled);
  settle(joining, everyone);
  return heads;
}
