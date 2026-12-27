import type { Share } from "@/lib/islet-map";
import { distance, overlapArea, rectsOverlap, squareAround, unionRect, type Point, type Rect } from "@/lib/voyage-hit";

export const BADGE_SIZE = 24;
export const FOOT_SIZE = 10;
export const NUMBER_AT: Point = { x: 14, y: -13.5 };
const PIN_REACH = 19;
const NUMBER_REACH = 22;
const TAP_SIZE = 44;
const EDGE_SPILL = 16;
const SAME_PLACE = 6;
const GAP = 1;
const HEAD_ROOM = 22;
const SHORTEST = 18;
const LONGEST = 118;
const LENGTH_STEP = 5;
const DIRECTIONS = 28;
const PASSES = 6;
const COVERING_COST = 1000;
const COVERING_WEIGHT = 40;
const UNDER_HEAD_COST = 1000;
const STALK_OVER_PLACE_COST = 500;
const TOUCHING_COST = 100;
const TOUCHING_WEIGHT = 40;
const OUTSIDE_WEIGHT = 40;
const HANGING_WEIGHT = 4;
const LOWEST_ABOVE = 8;
const CROSSING_COST = 80;
const MOVING_COST = 300;
const ROOM_TRIES = 30;
const ROOM_ROUNDS = 2;
const STALK_REACH = 2;
const TOWARD = 0.75;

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

export type Line = readonly [Point, Point];

interface PinStalk {
  ids: readonly string[];
  foot: Share;
  lines: readonly Line[];
}

export interface PinLayout {
  heads: Map<string, Point>;
  stalks: PinStalk[];
}

interface Stand {
  ids: string[];
  kind: Mark["kind"];
  foot: Share;
  rise: number;
}

interface Choice {
  heads: Point[];
  rects: Rect[];
  lines: Line[];
  bounds: Rect;
  price: number;
}

const cents = (value: number) => Math.round(value * 100) / 100;
const add = (from: Point, to: Point): Point => ({ x: from.x + to.x, y: from.y + to.y });
const minus = (point: Point, from: Point): Point => ({ x: cents(point.x - from.x), y: cents(point.y - from.y) });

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

function crosses([a, b]: Line, [c, d]: Line): boolean {
  const side = (from: Point, to: Point, point: Point) =>
    Math.sign((to.x - from.x) * (point.y - from.y) - (to.y - from.y) * (point.x - from.x));
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

function shareNearest([from, to]: Line, point: Point): number {
  const [x, y] = [to.x - from.x, to.y - from.y];
  const length = x * x + y * y;
  return length === 0 ? 0 : Math.min(1, Math.max(0, ((point.x - from.x) * x + (point.y - from.y) * y) / length));
}

const nearestOn = (line: Line, point: Point): Point => along(line[0], line[1], shareNearest(line, point));

function passesUnder([from, to]: Line, { left, top, right, bottom }: Rect): boolean {
  let [enter, leave] = [0, 1];
  for (const [start, step, low, high] of [
    [from.x, to.x - from.x, left - STALK_REACH, right + STALK_REACH],
    [from.y, to.y - from.y, top - STALK_REACH, bottom + STALK_REACH],
  ]) {
    if (step === 0) {
      if (start <= low || start >= high) return false;
      continue;
    }
    const [one, two] = [(low - start) / step, (high - start) / step];
    enter = Math.max(enter, Math.min(one, two));
    leave = Math.min(leave, Math.max(one, two));
  }
  return enter < leave;
}

function passesOver(line: Line, place: Point, reach: number): boolean {
  return distance(nearestOn(line, place), place) < Math.min(reach + STALK_REACH, distance(line[0], place) * TOWARD);
}

const REACHES: readonly Point[] = Array.from(
  { length: Math.floor((LONGEST - SHORTEST) / LENGTH_STEP) + 1 },
  (_, step) => SHORTEST + step * LENGTH_STEP,
).flatMap((length) =>
  Array.from({ length: DIRECTIONS }, (_, turn) => {
    const angle = (turn / DIRECTIONS) * 2 * Math.PI;
    return { x: Math.round(Math.sin(angle) * length), y: Math.round(-Math.cos(angle) * length) };
  }),
);

const ROWS: readonly Point[] = [
  { x: TAP_SIZE, y: 0 },
  { x: 0, y: TAP_SIZE },
];

function rowOf(count: number, step: Point): Point[] {
  return Array.from({ length: count }, (_, at) => {
    const from = at - (count - 1) / 2;
    return { x: step.x * from, y: step.y * from };
  });
}

function standsOf(marks: readonly Mark[], { width, height, dots }: MarkSpace): Stand[] {
  const apart = (one: Share, two: Share) => Math.hypot((one.left - two.left) * width, (one.top - two.top) * height);
  const roomAt = (foot: Share) => Math.min(...dots.at.map((dot) => apart(dot, foot)));
  const groups: Mark[][] = [];
  for (const mark of marks) {
    const isHere = ([first]: Mark[]) =>
      mark.kind === "pin" && first.kind === "pin" && apart(first.foot, mark.foot) <= SAME_PLACE;
    const group = groups.find(isHere);
    if (group) group.push(mark);
    else groups.push([mark]);
  }
  return groups.map((group) => ({
    ids: group.map(({ id }) => id),
    kind: group[0].kind,
    foot: group.map(({ foot }) => foot).reduce((best, foot) => (roomAt(foot) > roomAt(best) ? foot : best)),
    rise: Math.max(...group.map(({ rise }) => rise)),
  }));
}

function choicesFor(stand: Stand, stands: readonly Stand[], space: MarkSpace, before?: Point): Choice[] {
  const { width, height, headRoom, numbered, dots } = space;
  const pointAt = ({ left, top }: Share): Point => ({ x: left * width, y: top * height });
  const foot = pointAt(stand.foot);
  const ceiling = Math.min(HEAD_ROOM - headRoom, foot.y - stand.rise);
  const reach = (stand.kind === "pin" ? TAP_SIZE : BADGE_SIZE) / 2;
  const ownFoot = grown(footRect(foot));
  const others = [
    ...stands.filter((other) => other !== stand).map((other) => ({ at: pointAt(other.foot), size: FOOT_SIZE })),
    ...dots.at.map((dot) => ({ at: pointAt(dot), size: dots.size })),
  ].map(({ at, size }) => ({
    at,
    reach: size / 2,
    rect: grown(squareAround(at, size)),
    near: squareAround(at, size + STALK_REACH * 2),
  }));

  const choiceAt = (head: Point, row: readonly Point[], limit: number): Choice | null => {
    const middle = add(foot, head);
    const heads = row.map((step) => add(middle, step));
    let price = Math.hypot(head.x, head.y + stand.rise);
    if (stand.rise > 0) price += HANGING_WEIGHT * Math.max(0, head.y + LOWEST_ABOVE);
    if (before && (before.x !== head.x || before.y !== head.y)) price += MOVING_COST;
    for (const at of heads) {
      const outside =
        Math.max(0, reach - EDGE_SPILL - at.x) +
        Math.max(0, at.x + reach - EDGE_SPILL - width) +
        Math.max(0, ceiling - at.y) +
        Math.max(0, at.y - height);
      price += OUTSIDE_WEIGHT * outside;
    }
    if (price >= limit) return null;
    const rects = heads.map((at) => (stand.kind === "pin" ? pinRect(at, numbered) : badgeRect(at)));
    const bounds = grown(rects.reduce(unionRect, { left: foot.x, top: foot.y, right: foot.x, bottom: foot.y }));
    const isAside = head.x !== 0 || head.y !== 0 || heads.length > 1;
    const bar: Line = [heads[0], heads[heads.length - 1]];
    const lines: Line[] = [
      ...(isAside ? [[foot, nearestOn(bar, foot)] as const] : []),
      ...(heads.length > 1 ? [bar] : []),
    ];
    const hiding = (place: Rect) => {
      const hidden = rects.reduce((sum, rect) => sum + overlapArea(rect, place), 0);
      return hidden > 0 ? COVERING_COST + COVERING_WEIGHT * hidden : 0;
    };
    if (isAside) price += hiding(ownFoot);
    for (const other of others) {
      if (!rectsOverlap(bounds, other.near)) continue;
      price += hiding(other.rect);
      if (lines.some((line) => passesOver(line, other.at, other.reach))) price += STALK_OVER_PLACE_COST;
      if (price >= limit) return null;
    }
    return price >= limit ? null : { heads, rects, lines, bounds, price };
  };

  const count = stand.ids.length;
  const rows = count > 1 ? ROWS.map((step) => rowOf(count, step)) : [rowOf(1, ROWS[0])];
  const within = (limit: number) =>
    [{ x: 0, y: 0 - stand.rise }, ...REACHES]
      .flatMap((head) => rows.flatMap((row) => choiceAt(head, row, limit) ?? []))
      .sort((a, b) => a.price - b.price);
  const clear = within(STALK_OVER_PLACE_COST);
  return clear.length > 0 ? clear : within(Infinity);
}

function clash(one: Choice, two: Choice): number {
  if (!rectsOverlap(one.bounds, two.bounds)) return 0;
  let price = 0;
  for (const mine of one.rects) {
    for (const theirs of two.rects) {
      const shared = overlapArea(grown(mine), theirs);
      if (shared > 0) price += TOUCHING_COST + TOUCHING_WEIGHT * shared;
    }
  }
  for (const mine of one.lines) for (const theirs of two.lines) if (crosses(mine, theirs)) price += CROSSING_COST;
  const goesUnder = (lines: readonly Line[], rects: readonly Rect[]) =>
    lines.some((line) => rects.some((rect) => passesUnder(line, rect)));
  if (goesUnder(one.lines, two.rects)) price += UNDER_HEAD_COST;
  if (goesUnder(two.lines, one.rects)) price += UNDER_HEAD_COST;
  return price;
}

interface Settled {
  picks: Choice[];
  price: number;
}

type Choices = readonly (readonly Choice[])[];

function cheapest(options: readonly Choice[], others: readonly Choice[]): Choice {
  let best = options[0];
  let least = Infinity;
  for (const choice of options) {
    if (choice.price >= least) break;
    let price = choice.price;
    for (const other of others) {
      price += clash(choice, other);
      if (price >= least) break;
    }
    if (price < least) [best, least] = [choice, price];
  }
  return best;
}

const without = (picks: readonly Choice[], index: number) => picks.filter((_, other) => other !== index);

function totalOf(picks: readonly Choice[]): number {
  return picks.reduce(
    (sum, one, at) => sum + one.price + picks.slice(at + 1).reduce((more, two) => more + clash(one, two), 0),
    0,
  );
}

function settle(choices: Choices, order: readonly number[]): Settled {
  const picks: Choice[] = [];
  for (let pass = 0; pass < PASSES; pass += 1) {
    let moved = false;
    for (const index of order) {
      const best = cheapest(choices[index], without(picks, index));
      if (picks[index] !== best) moved = true;
      picks[index] = best;
    }
    if (!moved) break;
  }
  return { picks, price: totalOf(picks) };
}

function makingRoom(choices: Choices, settled: Settled, index: number): Settled {
  let best = settled;
  for (const choice of choices[index].slice(0, ROOM_TRIES)) {
    const picks = [...settled.picks];
    picks[index] = choice;
    const inTheWay = picks.flatMap((pick, at) => (at !== index && clash(choice, pick) > 0 ? [at] : []));
    for (const at of inTheWay) picks[at] = cheapest(choices[at], without(picks, at));
    const price = totalOf(picks);
    if (price < best.price) best = { picks, price };
  }
  return best;
}

function untangled(choices: Choices, settled: Settled): Settled {
  let best = settled;
  for (let round = 0; round < ROOM_ROUNDS; round += 1) {
    const before = best;
    before.picks.forEach((_, index) => {
      const pick = best.picks[index];
      const trouble = pick.price + without(best.picks, index).reduce((sum, other) => sum + clash(pick, other), 0);
      if (trouble >= STALK_OVER_PLACE_COST) best = makingRoom(choices, best, index);
    });
    if (best === before) break;
  }
  return best;
}

const turnedBy = (order: readonly number[], by: number) => [...order.slice(by), ...order.slice(0, by)];

export function layoutPins(marks: readonly Mark[], space: MarkSpace, before?: PinLayout): PinLayout {
  const { width, height } = space;
  const stands = standsOf(marks, space);
  const choices = stands.map((stand) =>
    choicesFor(stand, stands, space, stand.ids.length === 1 ? before?.heads.get(stand.ids[0]) : undefined),
  );
  const forward = stands.map((_, index) => index);
  const third = Math.ceil(stands.length / 3);
  const orders = [forward, [...forward].reverse(), turnedBy(forward, third), turnedBy(forward, third * 2)];
  let best = settle(choices, orders[0]);
  for (const order of orders.slice(1)) {
    if (best.price < CROSSING_COST) break;
    const next = settle(choices, order);
    if (next.price < best.price) best = next;
  }
  best = untangled(choices, best);
  const footOf = new Map(marks.map(({ id, foot }) => [id, { x: foot.left * width, y: foot.top * height }]));
  const heads = stands.flatMap(({ ids }, index) =>
    ids.map((id, at): [string, Point] => [id, minus(best.picks[index].heads[at], footOf.get(id) as Point)]),
  );
  const stalks = stands.map(({ ids, foot }, index) => {
    const from = { x: foot.left * width, y: foot.top * height };
    const lines = best.picks[index].lines.map(([one, two]): Line => [minus(one, from), minus(two, from)]);
    return { ids, foot, lines };
  });
  return { heads: new Map(heads), stalks: stalks.filter(({ lines }) => lines.length > 0) };
}
