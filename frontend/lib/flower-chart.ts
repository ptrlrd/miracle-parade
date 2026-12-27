import type { BreedingPair } from "@/lib/flower-breeding";

export const CHART_ANCHOR = "flower-chart-";

export function chartAnchor(key: string): string {
  return `${CHART_ANCHOR}${key.replace(/\W+/g, "-")}`;
}

export interface FlowColor {
  key: string;
  seed: boolean;
}

export interface FlowLayout<T extends FlowColor> {
  base: { color: T; quiet: boolean }[];
  steps: { step: number; cards: { color: T; pair: BreedingPair | null }[] }[];
  unrouted: T[];
}

export function colorDepths(
  colors: readonly FlowColor[],
  pairs: readonly BreedingPair[],
): Map<string, number> {
  const depth = new Map<string, number>();
  for (const color of colors) if (color.seed) depth.set(color.key, 0);
  let changed = true;
  while (changed) {
    changed = false;
    for (const pair of pairs) {
      const a = depth.get(pair.a);
      const b = depth.get(pair.b);
      if (a === undefined || b === undefined) continue;
      const next = Math.max(a, b) + 1;
      const known = depth.get(pair.result);
      if (known === undefined || next < known) {
        depth.set(pair.result, next);
        changed = true;
      }
    }
  }
  return depth;
}

export function crossStep(depth: ReadonlyMap<string, number>, a: string, b: string): number | null {
  const first = depth.get(a);
  const second = depth.get(b);
  return first === undefined || second === undefined ? null : Math.max(first, second) + 1;
}

export function parentPair(
  color: string,
  depth: ReadonlyMap<string, number>,
  pairs: readonly BreedingPair[],
): BreedingPair | undefined {
  const level = depth.get(color);
  if (level === undefined) return undefined;
  return pairs.find((pair) => pair.result === color && crossStep(depth, pair.a, pair.b) === level);
}

export function flowLayout<T extends FlowColor>(
  colors: readonly T[],
  pairs: readonly BreedingPair[],
): FlowLayout<T> {
  const depth = colorDepths(colors, pairs);
  const used = new Set(pairs.flatMap((pair) => [pair.a, pair.b]));
  const bred = colors.filter((color) => !color.seed);
  const top = Math.max(0, ...bred.map((color) => depth.get(color.key) ?? 0));
  const steps = [];
  for (let step = 1; step <= top; step += 1) {
    const cards = bred
      .filter((color) => depth.get(color.key) === step)
      .map((color) => ({ color, pair: parentPair(color.key, depth, pairs) ?? null }));
    steps.push({ step, cards });
  }
  return {
    base: colors
      .filter((color) => color.seed)
      .map((color) => ({ color, quiet: pairs.length > 0 && !used.has(color.key) })),
    steps,
    unrouted: pairs.length > 0 ? bred.filter((color) => !depth.has(color.key)) : [],
  };
}
