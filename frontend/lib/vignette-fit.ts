import type { DataCell, DataTable } from "@/lib/data-tables";
import { localize } from "@/lib/localize";
import { SKILL_SECTION, splitLines, statusOf, tileIds } from "@/lib/vignettes";
import type { Furniture, Locale, Localized, TagId } from "@/types/game-data";

const FITS: Readonly<Record<string, TagId>> = {
  Seat: "furniture:seating",
  Table: "furniture:table",
  Lighting: "furniture:lighting",
  "Potted Plant": "furniture:potted-plant",
  "Playground Decor": "furniture:playground-decor",
  Shelf: "furniture:rack-shelf",
  Plushie: "furniture:plushie",
  Fence: "furniture:fence",
  Bathtub: "furniture:bathtub",
  Computer: "furniture:computer",
};
const AMOUNT = /\s*[x×]\s*\d+\s*$/i;
const ON_A_TABLE = /\s+placed on a table$/i;

export interface FittingVignette {
  id: string;
  name: string;
  stars: number;
  number: number;
  image: string | null;
  countsAs: string | null;
}

function words(cell: DataCell | undefined): Localized {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell) ? cell : {};
}

function numberOf(cell: DataCell | undefined): number {
  return typeof cell === "number" ? cell : Number.MAX_SAFE_INTEGER;
}

export function fittingVignettes(
  table: DataTable | null | undefined,
  piece: Pick<Furniture, "id" | "subType" | "leafType">,
  locale: Locale,
): FittingVignette[] {
  const rows = (table?.sections ?? []).filter((section) => section.id !== SKILL_SECTION).flatMap((section) => section.rows);
  const ids = tileIds(rows.map((row) => words(row.name).eng ?? ""));
  const own = [piece.subType?.value, piece.leafType?.value];
  return rows
    .flatMap((row, at): FittingVignette[] => {
      if (!words(row.name).eng || statusOf(row.status) !== "live") return [];
      const named = Array.isArray(row.items) && row.items.some((item) => item.ref === piece.id);
      const needs = splitLines(words(row.other).eng ?? "").map((line) => line.replace(AMOUNT, "").replace(ON_A_TABLE, ""));
      const need = needs.findIndex((line) => own.includes(FITS[line] ?? "none"));
      if (!named && need < 0) return [];
      const shown = splitLines(localize(words(row.other), locale))[need] ?? "";
      return [
        {
          id: ids[at],
          name: localize(words(row.name), locale),
          stars: typeof row.stars === "number" ? row.stars : 0,
          number: numberOf(row.number),
          image: typeof row.image === "string" ? row.image : null,
          countsAs: named ? null : shown.replace(AMOUNT, "").replace(ON_A_TABLE, "") || needs[need],
        },
      ];
    })
    .sort(
      (a, b) =>
        Number(a.countsAs !== null) - Number(b.countsAs !== null) || a.stars - b.stars || a.number - b.number,
    );
}
