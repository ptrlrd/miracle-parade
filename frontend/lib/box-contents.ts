import type { DataTable } from "@/lib/data-tables";

const BOX_SECTION = "box-contents";

export interface BoxPiece {
  id: string;
  chance: number | null;
}

export function boxContents(shops: DataTable | null | undefined, box: string): BoxPiece[] {
  const rows = shops?.sections.find((section) => section.id === BOX_SECTION)?.rows ?? [];
  return rows
    .filter((row) => Array.isArray(row.box) && row.box.some((item) => item.ref === box))
    .flatMap((row) =>
      (Array.isArray(row.item) ? row.item : []).flatMap((item) =>
        item.ref ? [{ id: item.ref, chance: typeof row.chance === "number" ? row.chance : null }] : [],
      ),
    )
    .sort((a, b) => (b.chance ?? 0) - (a.chance ?? 0));
}
