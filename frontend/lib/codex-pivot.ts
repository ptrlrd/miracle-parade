import type { DataCell, DataColumn, DataSection } from "@/lib/data-tables";

const STAR_KEYS = ["stars1", "stars2", "stars3"] as const;
const STAR_LABELS = ["★", "★★", "★★★"] as const;

export function pivotCodexScores(section: DataSection): DataSection {
  const category = section.columns.find((column) => column.key === "category");
  const rarity = section.columns.find((column) => column.key === "rarity");
  if (!category || !rarity) return section;
  const order: string[] = [];
  const grouped = new Map<string, Record<string, DataCell>>();
  for (const row of section.rows) {
    const stars = row.stars;
    if (typeof stars !== "number" || stars < 1 || stars > STAR_KEYS.length) return section;
    const id = `${JSON.stringify(row.category)}|${String(row.rarity)}`;
    let target = grouped.get(id);
    if (!target) {
      target = { category: row.category, rarity: row.rarity };
      grouped.set(id, target);
      order.push(id);
    }
    target[STAR_KEYS[stars - 1]] = row.score;
  }
  const starColumns: DataColumn[] = STAR_KEYS.map((key, at) => ({
    key,
    label: { eng: STAR_LABELS[at] },
    type: "number",
  }));
  return {
    ...section,
    columns: [category, rarity, ...starColumns],
    rows: order.map((id) => grouped.get(id) as Record<string, DataCell>),
  };
}
