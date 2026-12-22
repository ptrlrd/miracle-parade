import type { DataCell, DataItem } from "@/lib/data-tables";
import type { SizeRow } from "@/lib/creature-sizes";

type Row = Record<string, DataCell>;

export const BROWSE_LIST_ANCHOR = "browse-list";

export const RULE_PICK_PARAMS = ["catch", "sizes", "ranks", "drops"] as const;

export const KEPT_QUERY_KEYS = ["doing", ...RULE_PICK_PARAMS] as const;

export const GALLERY_RULE_ANCHORS = {
  catching: "how-catching-works",
  sizes: "creature-sizes",
  omni: "omni-gallery",
  omnidex: "omnidex-ranks",
  drops: "drops",
} as const;

export function rankedSizes(rows: readonly SizeRow[]): SizeRow[] {
  const order = (row: SizeRow) => (row.range ? [row.range.max, row.range.min] : [-1, -1]);
  return rows
    .map((row, at) => ({ row, at }))
    .sort((a, b) => {
      const [aMax, aMin] = order(a.row);
      const [bMax, bMin] = order(b.row);
      return bMax - aMax || bMin - aMin || a.at - b.at;
    })
    .map(({ row }) => row);
}

export function withNamedRefs(
  rows: readonly Row[],
  keys: readonly string[],
  find: (englishName: string, itemId?: number) => string | undefined,
): Row[] {
  return rows.map((row) => {
    const next: Row = { ...row };
    for (const key of keys) {
      const cell = row[key];
      if (!Array.isArray(cell)) continue;
      next[key] = cell.map((item): DataItem => {
        if (item.ref) return item;
        const ref = find((item.name?.eng ?? "").trim().toLowerCase(), item.itemId);
        return ref ? { ...item, ref } : item;
      });
    }
    return next;
  });
}
