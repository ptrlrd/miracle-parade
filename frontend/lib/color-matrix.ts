import type { Localized } from "@/types/game-data";

export function englishName(name: Localized | undefined): string {
  return typeof name?.eng === "string" ? name.eng.trim() : "";
}

export function pairKey(a: string, b: string): string {
  return a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`;
}

export interface KeyedPair<T> {
  a: string;
  b: string;
  value: T;
}

export function indexPairs<T>(pairs: KeyedPair<T>[]): Map<string, T> {
  const index = new Map<string, T>();
  for (const { a, b, value } of pairs) {
    if (!a || !b || a === b) continue;
    const key = pairKey(a, b);
    if (!index.has(key)) index.set(key, value);
  }
  return index;
}

export function uniqueKeys(...lists: string[][]): string[] {
  return [...new Set(lists.flat())].filter(Boolean);
}

export type PairState<T> = { kind: "same" } | { kind: "missing" } | { kind: "pair"; value: T };

export function pairState<T>(index: Map<string, T>, a: string, b: string): PairState<T> {
  if (a === b) return { kind: "same" };
  const value = index.get(pairKey(a, b));
  return value === undefined ? { kind: "missing" } : { kind: "pair", value };
}
