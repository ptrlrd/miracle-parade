import type { ArtSource } from "@/lib/placeholder-art";
import type { CritterCategory } from "@/types/game-data";
import type { OwnCatch } from "@/lib/editor-api";

export const RECORDS_PATH = "/tools/catch-records";
export const SIZE_MAX = 9999.99;
export const CREATURE_MATCHES = 8;
export const CATCH_EVENT = "mp-catch-change";

export interface RecordCreature {
  id: string;
  slug: string;
  name: string;
  english: string;
  category: CritterCategory;
  art: ArtSource;
}

export interface SizeRange {
  min: number;
  max: number;
}

export type SizeError = "size" | "decimals" | "tooBig" | "tooSmall";
export type SizeCheck = { ok: true; size: number } | { ok: false; error: SizeError };

const SIZE = /^\d{1,4}(?:[.,]\d*)?$|^[.,]\d+$/;

export function parseSize(text: string): SizeCheck {
  const raw = text.trim().replace(/\s*cm$/i, "");
  if (!SIZE.test(raw)) return { ok: false, error: "size" };
  const [, decimals = ""] = raw.split(/[.,]/);
  if (decimals.length > 2) return { ok: false, error: "decimals" };
  const size = Number(raw.replace(",", "."));
  if (!Number.isFinite(size) || size <= 0 || size > SIZE_MAX) return { ok: false, error: "size" };
  return { ok: true, size };
}

export function checkSize(text: string, range: SizeRange | null): SizeCheck {
  const parsed = parseSize(text);
  if (!parsed.ok || !range) return parsed;
  if (parsed.size > range.max) return { ok: false, error: "tooBig" };
  if (parsed.size < range.min) return { ok: false, error: "tooSmall" };
  return parsed;
}

function fold(text: string): string {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

export function matchCreatures(
  creatures: readonly RecordCreature[],
  query: string,
  limit = CREATURE_MATCHES,
): RecordCreature[] {
  const wanted = fold(query);
  if (!wanted) return [];
  const starts: RecordCreature[] = [];
  const holds: RecordCreature[] = [];
  for (const creature of creatures) {
    const names = [fold(creature.name), fold(creature.english)];
    if (names.some((name) => name.startsWith(wanted))) starts.push(creature);
    else if (names.some((name) => name.includes(wanted))) holds.push(creature);
  }
  return [...starts, ...holds].slice(0, limit);
}

export function findOwn(records: readonly OwnCatch[], creature: string): OwnCatch | null {
  return records.find((record) => record.creature === creature) ?? null;
}

export function nameChoice(
  picked: boolean | null,
  own: OwnCatch | null,
): { shown: boolean; sent: { anonymous?: boolean } } {
  return { shown: picked ?? own?.anonymous ?? false, sent: picked === null ? {} : { anonymous: picked } };
}

export function withSaved(records: readonly OwnCatch[], saved: OwnCatch): OwnCatch[] {
  return [saved, ...records.filter((record) => record.creature !== saved.creature)];
}

export function withoutCreature(records: readonly OwnCatch[], creature: string): OwnCatch[] {
  return records.filter((record) => record.creature !== creature);
}

export function beatsBest(best: number | null, size: number): boolean {
  return best === null || size > best;
}
