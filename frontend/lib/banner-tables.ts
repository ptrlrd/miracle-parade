import type { DataSection, DataTable } from "@/lib/data-tables";
import type { BannerTable } from "@/types/game-data";

export interface BannerPart {
  table: string;
  section: DataSection;
}

export function bannerParts(
  picks: readonly BannerTable[],
  tables: ReadonlyMap<string, DataTable | null>,
): BannerPart[] {
  return picks.flatMap((pick) => {
    const section = tables.get(pick.table)?.sections.find((found) => found.id === pick.section);
    return section ? [{ table: pick.table, section }] : [];
  });
}
