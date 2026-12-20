import type { Locale } from "@/i18n/locales";
import { englishName } from "@/lib/color-matrix";
import type { DataCell, DataItem } from "@/lib/data-tables";
import { localize } from "@/lib/localize";
import type { Localized } from "@/types/game-data";

export const INITIAL_PAIRINGS = 12;

export interface PairingFlower {
  key: string;
  label: string;
  icon: string | null;
}

export interface Pairing {
  key: string;
  a: PairingFlower;
  b: PairingFlower;
  result: PairingFlower;
}

export interface PairingGroup {
  id: string;
  label: string;
  rows: Pairing[];
}

function nameOf(cell: DataCell | undefined): Localized {
  if (typeof cell !== "object" || cell === null || Array.isArray(cell)) return {};
  return Object.fromEntries(Object.entries(cell).filter(([, value]) => typeof value === "string"));
}

function itemsOf(cell: DataCell | undefined): DataItem[] {
  return Array.isArray(cell) ? cell : [];
}

function slug(text: string): string {
  return text.replace(/\W+/g, "-");
}

export function groupPairings(
  rows: Record<string, DataCell>[],
  locale: Locale,
  iconOf: (ref: string) => string | null,
  otherLabel: string,
): PairingGroup[] {
  const flowerOf = (cell: DataCell | undefined): PairingFlower => {
    const item = itemsOf(cell)[0];
    const names = nameOf(item?.name);
    return {
      key: englishName(names),
      label: localize(names, locale),
      icon: typeof item?.ref === "string" && item.ref ? iconOf(item.ref) : null,
    };
  };

  const named = new Map<string, PairingGroup>();
  const usedIds = new Set<string>(["breed-other-species"]);
  const uniqueId = (english: string): string => {
    const base = `breed-${slug(english)}`;
    let id = base;
    for (let n = 2; usedIds.has(id); n += 1) id = `${base}-${n}`;
    usedIds.add(id);
    return id;
  };
  const unsorted: PairingGroup = { id: "breed-other-species", label: otherLabel, rows: [] };
  rows.forEach((row, at) => {
    const species = nameOf(row.species);
    const english = englishName(species);
    const a = flowerOf(row.parentA);
    const b = flowerOf(row.parentB);
    const pairing = { key: `${a.key}|${b.key}|${at}`, a, b, result: flowerOf(row.result) };
    if (!english) {
      unsorted.rows.push(pairing);
      return;
    }
    const group = named.get(english) ?? { id: uniqueId(english), label: localize(species, locale), rows: [] };
    group.rows.push(pairing);
    named.set(english, group);
  });
  return unsorted.rows.length > 0 ? [...named.values(), unsorted] : [...named.values()];
}

export function shownGroupCount(groups: readonly PairingGroup[], wanted: number): number {
  let rows = 0;
  for (let at = 0; at < groups.length; at += 1) {
    if (rows >= wanted) return at;
    rows += groups[at].rows.length;
  }
  return groups.length;
}
