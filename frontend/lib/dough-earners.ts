import type { CreatureSketch } from "@/lib/creature-index";
import type { DataTable } from "@/lib/data-tables";
import { localize } from "@/lib/localize";
import type { CritterCategory, Locale } from "@/types/game-data";

const GROUPS: readonly CritterCategory[] = ["fish", "bug", "critter"];
const TOP_SELLERS = 5;
const GRADES = ["Regular", "Dreamcrown", "Radiant Crown"];
const TRACKS_SECTION = "neighbor-keepsakes";
const DOUGH = "Dough";

export function topSellers(sketches: readonly CreatureSketch[]): { category: CritterCategory; ids: string[] }[] {
  return GROUPS.map((category) => ({
    category,
    ids: sketches
      .filter((each) => each.category === category && each.price > 0)
      .sort((a, b) => b.price - a.price || a.no - b.no)
      .slice(0, TOP_SELLERS)
      .map((each) => each.id),
  })).filter((group) => group.ids.length > 0);
}

export interface GradeRange {
  grade: string;
  low: number;
  high: number;
}

export function gradeRanges(table: DataTable | null | undefined, locale: Locale): GradeRange[] {
  const rows = (table?.sections ?? []).flatMap((section) => section.rows);
  return GRADES.flatMap((english) => {
    const own = rows.flatMap((row) => {
      const { grade, sell } = row;
      if (typeof grade !== "object" || grade === null || Array.isArray(grade) || grade.eng !== english) return [];
      return typeof sell === "number" ? [{ name: localize(grade, locale), sell }] : [];
    });
    if (own.length === 0) return [];
    const prices = own.map((row) => row.sell);
    return [{ grade: own[0].name, low: Math.min(...prices), high: Math.max(...prices) }];
  });
}

export function doughTracks(table: DataTable | null | undefined, locale: Locale): string[] {
  const rows = table?.sections.find((section) => section.id === TRACKS_SECTION)?.rows ?? [];
  const names = rows.flatMap((row) => {
    const gives = Array.isArray(row.reward) && row.reward.some((item) => item.name.eng === DOUGH);
    return gives && Array.isArray(row.neighbor) ? row.neighbor.map((item) => localize(item.name, locale)) : [];
  });
  return [...new Set(names)];
}
