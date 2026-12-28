import type { DataMention } from "@/lib/data-tables";
import type { Entity } from "@/types/game-data";

export function linkFruit(mention: DataMention, pages: readonly Entity[]): DataMention {
  const byName = new Map(pages.map((page) => [(page.name.eng ?? "").toLowerCase(), page.id]));
  return {
    ...mention,
    rows: mention.rows.map((row) => ({
      ...row,
      ...(Array.isArray(row.item)
        ? {
            item: row.item.map((item) => {
              const ref = item.ref ?? byName.get((item.name.eng ?? "").toLowerCase());
              return ref ? { ...item, ref } : item;
            }),
          }
        : {}),
    })),
  };
}
