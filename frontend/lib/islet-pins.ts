import type { Share } from "@/lib/islet-map";
import { overlapArea, squareAround, type Point, type Rect } from "@/lib/voyage-hit";

export const BADGE_SIZE = 24;
export const FOOT_SIZE = 10;
export const NUMBER_AT: Point = { x: 14, y: -13.5 };
const PIN_REACH = 19;
const NUMBER_REACH = 22;
const GAP = 1;
const HEAD_ROOM = 22;
const SHORTEST = 18;
const LONGEST = 118;
const LENGTH_STEP = 5;
const DIRECTIONS = 28;
const PASSES = 6;
const COVERING_COST = 1000;
const COVERING_WEIGHT = 40;
const TOUCHING_COST = 100;
const TOUCHING_WEIGHT = 40;
const OUTSIDE_WEIGHT = 40;
const HANGING_WEIGHT = 4;
const LOWEST_ABOVE = 8;
const CROSSING_COST = 80;
const UNDER_HEAD_COST = 160;
const STALK_OVER_FOOT_COST = 30;
const STALK_START = 0.25;

export interface Mark {
  id: string;
  kind: "pin" | "badge";
  foot: Share;
  rise: number;
}

export interface MarkSpace {
  width: number;
  height: number;
  headRoom: number;
  numbered: boolean;
  dots: { size: number; at: readonly Share[] };
}

interface Choice {
  head: Point;
  rect: Rect;
  stalk: Point[];
  price: number;
}

const add = (from: Point, to: Point): Point => ({ x: from.x + to.x, y: from.y + to.y });

export function pinRect({ x, y }: Point, numbered: boolean): Rect {
  const reach = numbered ? NUMBER_REACH : PIN_REACH;
  return { left: x - PIN_REACH, top: y - reach, right: x + reach, bottom: y + PIN_REACH };
}

export const badgeRect = (center: Point): Rect => squareAround(center, BADGE_SIZE);
export const footRect = (center: Point): Rect => squareAround(center, FOOT_SIZE);

const grown = ({ left, top, right, bottom }: Rect): Rect => ({
  left: left - GAP,
  top: top - GAP,
  right: right + GAP,
  bottom: bottom + GAP,
});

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

const isBeside = ([a, b]: readonly Point[], { left, top, right, bottom }: Rect) =>
  Math.max(a.x, b.x) < left || Math.min(a.x, b.x) > right || Math.max(a.y, b.y) < top || Math.min(a.y, b.y) > bottom;

const passesOver = (stalk: readonly Point[], rect: Rect) =>
  !isBeside(stalk, rect) && diagonals(rect).some((line) => crosses(stalk, line));

const isAside = ({ x, y }: Point) => x !== 0 || y !== 0;

const REACHES: readonly Point[] = Array.from(
  { length: Math.floor((LONGEST - SHORTEST) / LENGTH_STEP) + 1 },
  (_, step) => SHORTEST + step * LENGTH_STEP,
).flatMap((length) =>
  Array.from({ length: DIRECTIONS }, (_, turn) => {
    const angle = (turn / DIRECTIONS) * 2 * Math.PI;
    return { x: Math.round(Math.sin(angle) * length), y: Math.round(-Math.cos(angle) * length) };
  }),
);

function choicesFor(mark: Mark, marks: readonly Mark[], space: MarkSpace): Choice[] {
  const { width, height, headRoom, numbered, dots } = space;
  const pointAt = ({ left, top }: Share): Point => ({ x: left * width, y: top * height });
  const foot = pointAt(mark.foot);
  const ceiling = Math.min(HEAD_ROOM - headRoom, foot.y - mark.rise);
  const ownFoot = grown(footRect(foot));
  const others = [
    ...marks.filter((other) => other !== mark).map((other) => grown(footRect(pointAt(other.foot)))),
    ...dots.at.map((dot) => grown(squareAround(pointAt(dot), dots.size))),
  ];

  const choiceAt = (head: Point): Choice => {
    const at = add(foot, head);
    const rect = mark.kind === "pin" ? pinRect(at, numbered) : badgeRect(at);
    const stalk = [along(foot, at, STALK_START), at];
    const outside =
      Math.max(0, -at.x) + Math.max(0, at.x - width) + Math.max(0, ceiling - at.y) + Math.max(0, at.y - height);
    const hanging = mark.rise > 0 ? Math.max(0, head.y + LOWEST_ABOVE) : 0;
    let price = Math.hypot(head.x, head.y + mark.rise) + OUTSIDE_WEIGHT * outside + HANGING_WEIGHT * hanging;
    for (const place of isAside(head) ? [ownFoot, ...others] : others) {
      const hidden = overlapArea(rect, place);
      if (hidden > 0) price += COVERING_COST + COVERING_WEIGHT * hidden;
      else if (passesOver(stalk, place)) price += STALK_OVER_FOOT_COST;
    }
    return { head, rect, stalk, price };
  };

  return [{ x: 0, y: 0 - mark.rise }, ...REACHES].map(choiceAt).sort((a, b) => a.price - b.price);
}

function clash(one: Choice, two: Choice): number {
  const shared = overlapArea(grown(one.rect), two.rect);
  let price = shared > 0 ? TOUCHING_COST + TOUCHING_WEIGHT * shared : 0;
  if (crosses(one.stalk, two.stalk)) price += CROSSING_COST;
  if (passesOver(one.stalk, two.rect) || passesOver(two.stalk, one.rect)) price += UNDER_HEAD_COST;
  return price;
}

interface Layout {
  heads: Choice[];
  price: number;
}

function settle(choices: readonly (readonly Choice[])[], order: readonly number[]): Layout {
  const heads: Choice[] = [];
  const cheapest = (index: number): Choice => {
    const others = heads.filter((_, other) => other !== index);
    let best = choices[index][0];
    let least = Infinity;
    for (const choice of choices[index]) {
      if (choice.price >= least) break;
      let price = choice.price;
      for (const other of others) {
        price += clash(choice, other);
        if (price >= least) break;
      }
      if (price < least) [best, least] = [choice, price];
    }
    return best;
  };
  for (let pass = 0; pass < PASSES; pass += 1) {
    let moved = false;
    for (const index of order) {
      const best = cheapest(index);
      if (heads[index] !== best) moved = true;
      heads[index] = best;
    }
    if (!moved) break;
  }
  const between = heads.map((one, at) => heads.slice(at + 1).reduce((sum, two) => sum + clash(one, two), 0));
  return { heads, price: heads.reduce((sum, { price }, at) => sum + price + between[at], 0) };
}

const turnedBy = (order: readonly number[], by: number) => [...order.slice(by), ...order.slice(0, by)];

export function clearHeads(marks: readonly Mark[], space: MarkSpace): Map<string, Point> {
  const choices = marks.map((mark) => choicesFor(mark, marks, space));
  const forward = marks.map((_, index) => index);
  const third = Math.ceil(marks.length / 3);
  const orders = [forward, [...forward].reverse(), turnedBy(forward, third), turnedBy(forward, third * 2)];
  let best = settle(choices, orders[0]);
  for (const order of orders.slice(1)) {
    if (best.price < CROSSING_COST) break;
    const next = settle(choices, order);
    if (next.price < best.price) best = next;
  }
  return new Map(marks.map(({ id }, index) => [id, best.heads[index].head]));
}
