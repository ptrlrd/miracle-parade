export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export type LabelSide =
  | "below"
  | "above"
  | "right"
  | "left"
  | "belowRight"
  | "belowLeft"
  | "aboveRight"
  | "aboveLeft"
  | "belowStart"
  | "belowEnd"
  | "aboveStart"
  | "aboveEnd"
  | "rightUp"
  | "rightDown"
  | "leftUp"
  | "leftDown";

export interface LabelMetrics {
  fontPx: number;
  iconPx: number;
  maxWidth: number;
  measure: (text: string) => number;
}

export interface Spot {
  id: string;
  text: string;
  x: number;
  y: number;
}

export interface Placed extends Spot {
  rise: number;
  center: Point;
  side: LabelSide;
  label: Rect;
  icon: Rect;
}

export interface HitArea {
  key: string;
  members: Placed[];
  center: Point;
  rect: Rect;
  polygon: Point[];
}

export const HIT_SIZE = 44;
export const CHOOSER_DISTANCE = 30;

const SIDES: LabelSide[] = [
  "below",
  "above",
  "right",
  "left",
  "belowRight",
  "belowLeft",
  "aboveRight",
  "aboveLeft",
  "belowStart",
  "belowEnd",
  "aboveStart",
  "aboveEnd",
  "rightUp",
  "rightDown",
  "leftUp",
  "leftDown",
];
const CORNER = 0.6;
const ICON_CLEARANCE = 0.85;
const SIDE_PENALTY = 0.5;
const LINE_HEIGHT = 1.1;
const LABEL_PAD = 4;
const OUTSIDE_WEIGHT = 200;
const EDGE_MARGIN = 4;
const BLOCK_WEIGHT = 200;
const ROW_TOLERANCE = 22;
const PASSES = 4;
const LABEL_WEIGHT = 3;
const ICON_WEIGHT = 100;
const OWN_ICON_WEIGHT = 100000;

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function squareAround(center: Point, size: number): Rect {
  const half = size / 2;
  return {
    left: center.x - half,
    top: center.y - half,
    right: center.x + half,
    bottom: center.y + half,
  };
}

export function unionRect(a: Rect, b: Rect): Rect {
  return {
    left: Math.min(a.left, b.left),
    top: Math.min(a.top, b.top),
    right: Math.max(a.right, b.right),
    bottom: Math.max(a.bottom, b.bottom),
  };
}

export function overlapArea(a: Rect, b: Rect): number {
  const width = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return width > 0 && height > 0 ? width * height : 0;
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return overlapArea(a, b) > 0;
}

export function wrapLabel(
  text: string,
  metrics: LabelMetrics,
): { lines: number; width: number } {
  const room = metrics.maxWidth - LABEL_PAD;
  const words = text.split(" ");
  let lines = 1;
  let current = "";
  let widest = 0;
  for (const word of words) {
    const attempt = current ? `${current} ${word}` : word;
    if (current && metrics.measure(attempt) > room) {
      widest = Math.max(widest, metrics.measure(current));
      lines += 1;
      current = word;
    } else {
      current = attempt;
    }
  }
  widest = Math.max(widest, metrics.measure(current));
  return { lines: Math.min(2, lines), width: Math.min(metrics.maxWidth, widest + LABEL_PAD) };
}

export function labelSize(text: string, metrics: LabelMetrics): { width: number; height: number } {
  const { lines, width } = wrapLabel(text, metrics);
  return { width, height: lines * metrics.fontPx * LINE_HEIGHT };
}

export function labelRise(text: string, metrics: LabelMetrics): number {
  return labelSize(text, metrics).height / 2;
}

export function labelRect(
  text: string,
  center: Point,
  side: LabelSide,
  metrics: LabelMetrics,
): Rect {
  const { width, height } = labelSize(text, metrics);
  const reach = metrics.iconPx / 2;
  if (side === "belowStart" || side === "belowEnd" || side === "aboveStart" || side === "aboveEnd") {
    const top = side.startsWith("below") ? center.y + reach : center.y - reach - height;
    const left = side.endsWith("Start") ? center.x - reach : center.x + reach - width;
    return { left, top, right: left + width, bottom: top + height };
  }
  if (side === "rightUp" || side === "rightDown" || side === "leftUp" || side === "leftDown") {
    const left = side.startsWith("right") ? center.x + reach : center.x - reach - width;
    const top = side.endsWith("Up") ? center.y - height : center.y;
    return { left, top, right: left + width, bottom: top + height };
  }
  if (side === "below") {
    const top = center.y + reach;
    return { left: center.x - width / 2, top, right: center.x + width / 2, bottom: top + height };
  }
  if (side === "above") {
    const bottom = center.y - reach;
    return {
      left: center.x - width / 2,
      top: bottom - height,
      right: center.x + width / 2,
      bottom,
    };
  }
  if (side === "right") {
    const left = center.x + reach;
    return { left, top: center.y - height / 2, right: left + width, bottom: center.y + height / 2 };
  }
  if (side === "belowRight" || side === "aboveRight") {
    const left = center.x + reach * CORNER;
    const top = side === "belowRight" ? center.y + reach * CORNER : center.y - reach * CORNER - height;
    return { left, top, right: left + width, bottom: top + height };
  }
  if (side === "belowLeft" || side === "aboveLeft") {
    const right = center.x - reach * CORNER;
    const top = side === "belowLeft" ? center.y + reach * CORNER : center.y - reach * CORNER - height;
    return { left: right - width, top, right, bottom: top + height };
  }
  const right = center.x - reach;
  return { left: right - width, top: center.y - height / 2, right, bottom: center.y + height / 2 };
}

export function outsideArea(rect: Rect, width: number, height: number, margin = 0): number {
  const area = (rect.right - rect.left) * (rect.bottom - rect.top);
  const inside = overlapArea(rect, { left: margin, top: margin, right: width - margin, bottom: height - margin });
  return area - inside;
}

const HORIZONTAL_SLIDE = new Set<LabelSide>(["below", "above", "belowStart", "belowEnd", "aboveStart", "aboveEnd"]);
const VERTICAL_SLIDE = new Set<LabelSide>(["left", "right", "rightUp", "rightDown", "leftUp", "leftDown"]);

function slideInside(rect: Rect, side: LabelSide, width: number, height: number): Rect {
  const along = (low: number, size: number, limit: number) =>
    size > limit - EDGE_MARGIN * 2 ? low : Math.min(Math.max(low, EDGE_MARGIN), limit - EDGE_MARGIN - size);
  if (HORIZONTAL_SLIDE.has(side)) {
    const left = along(rect.left, rect.right - rect.left, width);
    return { ...rect, left, right: left + (rect.right - rect.left) };
  }
  if (VERTICAL_SLIDE.has(side)) {
    const top = along(rect.top, rect.bottom - rect.top, height);
    return { ...rect, top, bottom: top + (rect.bottom - rect.top) };
  }
  return rect;
}

export function readingOrder<T extends { center: Point }>(items: T[]): T[] {
  const byTop = [...items].sort(
    (a, b) => a.center.y - b.center.y || a.center.x - b.center.x,
  );
  const ordered: T[] = [];
  let row: T[] = [];
  let rowTop = 0;
  const flush = () => {
    ordered.push(...row.sort((a, b) => a.center.x - b.center.x || a.center.y - b.center.y));
    row = [];
  };
  for (const item of byTop) {
    if (row.length > 0 && item.center.y - rowTop > ROW_TOLERANCE) flush();
    if (row.length === 0) rowTop = item.center.y;
    row.push(item);
  }
  flush();
  return ordered;
}

export function placeLabels(
  spots: Spot[],
  width: number,
  height: number,
  metrics: LabelMetrics,
  blocks: Rect[] = [],
): Placed[] {
  const base = spots.map((spot) => {
    const rise = labelRise(spot.text, metrics);
    const center = { x: spot.x * width, y: spot.y * height - rise };
    return { ...spot, rise, center, icon: squareAround(center, metrics.iconPx * ICON_CLEARANCE) };
  });
  const ordered = readingOrder(base);
  const choice = new Map<string, number>(ordered.map((item) => [item.id, 0]));
  const rectOf = (item: (typeof ordered)[number], rank: number) =>
    slideInside(labelRect(item.text, item.center, SIDES[rank], metrics), SIDES[rank], width, height);
  const rects = new Map<string, Rect>(ordered.map((item) => [item.id, rectOf(item, 0)]));

  const cost = (item: (typeof ordered)[number], rank: number): number => {
    const rect = rects.get(item.id) as Rect;
    let score = SIDE_PENALTY * rank + OUTSIDE_WEIGHT * outsideArea(rect, width, height, EDGE_MARGIN);
    for (const block of blocks) score += BLOCK_WEIGHT * overlapArea(rect, block);
    score += OWN_ICON_WEIGHT * overlapArea(rect, squareAround(item.center, metrics.iconPx));
    for (const other of ordered) {
      if (other.id === item.id) continue;
      score += ICON_WEIGHT * overlapArea(rect, other.icon);
      score += ICON_WEIGHT * overlapArea(rect, squareAround(other.center, metrics.iconPx));
      score += LABEL_WEIGHT * overlapArea(rect, rects.get(other.id) as Rect);
    }
    return score;
  };

  for (let pass = 0; pass < PASSES; pass += 1) {
    for (const item of ordered) {
      let bestRank = choice.get(item.id) as number;
      let bestScore = Number.POSITIVE_INFINITY;
      for (let rank = 0; rank < SIDES.length; rank += 1) {
        rects.set(item.id, rectOf(item, rank));
        const score = cost(item, rank);
        if (score < bestScore) {
          bestRank = rank;
          bestScore = score;
        }
      }
      choice.set(item.id, bestRank);
      rects.set(item.id, rectOf(item, bestRank));
    }
  }

  for (let pass = 0; pass < PASSES; pass += 1) {
    let improved = false;
    for (let a = 0; a < ordered.length; a += 1) {
      for (let b = a + 1; b < ordered.length; b += 1) {
        const first = ordered[a];
        const second = ordered[b];
        if (!rectsOverlap(rects.get(first.id) as Rect, rects.get(second.id) as Rect)) continue;
        const pairCost = () =>
          cost(first, choice.get(first.id) as number) + cost(second, choice.get(second.id) as number);
        let best = pairCost();
        let bestPair: [number, number] = [
          choice.get(first.id) as number,
          choice.get(second.id) as number,
        ];
        for (let one = 0; one < SIDES.length; one += 1) {
          for (let two = 0; two < SIDES.length; two += 1) {
            choice.set(first.id, one);
            choice.set(second.id, two);
            rects.set(first.id, rectOf(first, one));
            rects.set(second.id, rectOf(second, two));
            const score = pairCost();
            if (score < best - 1e-9) {
              best = score;
              bestPair = [one, two];
              improved = true;
            }
          }
        }
        choice.set(first.id, bestPair[0]);
        choice.set(second.id, bestPair[1]);
        rects.set(first.id, rectOf(first, bestPair[0]));
        rects.set(second.id, rectOf(second, bestPair[1]));
      }
    }
    if (!improved) break;
  }

  return ordered.map((item) => ({
    ...item,
    side: SIDES[choice.get(item.id) as number],
    label: rects.get(item.id) as Rect,
  }));
}

export function clusterSpots(items: Placed[], threshold: number): Placed[][] {
  const parent = items.map((_, at) => at);
  const find = (at: number): number => (parent[at] === at ? at : (parent[at] = find(parent[at])));
  for (let a = 0; a < items.length; a += 1)
    for (let b = a + 1; b < items.length; b += 1)
      if (distance(items[a].center, items[b].center) < threshold) parent[find(b)] = find(a);
  const groups = new Map<number, Placed[]>();
  items.forEach((item, at) => {
    const root = find(at);
    groups.set(root, [...(groups.get(root) ?? []), item]);
  });
  return [...groups.values()];
}

export function clipToCloser(polygon: Point[], own: Point, other: Point): Point[] {
  const middle = { x: (own.x + other.x) / 2, y: (own.y + other.y) / 2 };
  const normal = { x: other.x - own.x, y: other.y - own.y };
  const side = (point: Point) => (point.x - middle.x) * normal.x + (point.y - middle.y) * normal.y;
  const kept: Point[] = [];
  for (let at = 0; at < polygon.length; at += 1) {
    const from = polygon[at];
    const to = polygon[(at + 1) % polygon.length];
    const fromSide = side(from);
    const toSide = side(to);
    if (fromSide <= 0) kept.push(from);
    if (fromSide <= 0 !== toSide <= 0) {
      const t = fromSide / (fromSide - toSide);
      kept.push({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
    }
  }
  return kept;
}

export function rectPolygon(rect: Rect): Point[] {
  return [
    { x: rect.left, y: rect.top },
    { x: rect.right, y: rect.top },
    { x: rect.right, y: rect.bottom },
    { x: rect.left, y: rect.bottom },
  ];
}

export function hitAreas(placed: Placed[], threshold: number = CHOOSER_DISTANCE): HitArea[] {
  const groups = clusterSpots(placed, threshold).map((members) => {
    const center = {
      x: members.reduce((sum, member) => sum + member.center.x, 0) / members.length,
      y: members.reduce((sum, member) => sum + member.center.y, 0) / members.length,
    };
    const rect = members
      .map((member) => unionRect(squareAround(member.center, HIT_SIZE), member.label))
      .reduce(unionRect);
    return { key: members.map((member) => member.id).join("|"), members, center, rect };
  });
  return readingOrder(groups).map((group, _at, all) => {
    let polygon = rectPolygon(group.rect);
    for (const other of all) {
      if (other === group) continue;
      polygon = clipToCloser(polygon, group.center, other.center);
    }
    return { ...group, polygon };
  });
}

export function nearestArea(point: Point, areas: HitArea[]): HitArea | null {
  let best: HitArea | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const area of areas) {
    const gap = distance(point, area.center);
    if (gap < bestDistance) {
      best = area;
      bestDistance = gap;
    }
  }
  return best;
}

export function polygonContains(polygon: Point[], point: Point): boolean {
  let inside = false;
  for (let at = 0, back = polygon.length - 1; at < polygon.length; back = at, at += 1) {
    const a = polygon[at];
    const b = polygon[back];
    if (a.y > point.y !== b.y > point.y && point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x)
      inside = !inside;
  }
  return inside;
}

export function clipPath(area: HitArea): string {
  const points = area.polygon.map(
    (point) => `${(point.x - area.rect.left).toFixed(1)}px ${(point.y - area.rect.top).toFixed(1)}px`,
  );
  return `polygon(${points.join(", ")})`;
}
