import type { DataCell, DataMention } from "@/lib/data-tables";
import { isletPage, rowIsletName } from "@/lib/islets";
import { isletOpening } from "@/lib/islet-specialties";
import type { Entity, Islet, Localized } from "@/types/game-data";

const ISLETS_TABLE = "islets";
const ENCOUNTERS = "encounters";

export interface FoundIslet {
  name: Localized;
  page: Islet | null;
  unlock: Localized | null;
}

export interface FoundZone {
  id: string;
  title: Localized;
  islets: FoundIslet[];
}

function localized(cell: DataCell): Localized | null {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell) ? cell : null;
}

export function foundZones(mentions: readonly DataMention[], islets: readonly Entity[]): FoundZone[] {
  return mentions
    .filter((mention) => mention.key === ISLETS_TABLE && mention.section.id !== ENCOUNTERS)
    .map((mention) => ({
      id: mention.section.id,
      title: mention.section.title,
      islets: mention.rows.flatMap((row): FoundIslet[] => {
        const name = localized(row.islet);
        if (!name) return [];
        const unlock = localized(row.unlock);
        return [
          {
            name,
            page: isletPage(islets, rowIsletName(row)) ?? null,
            unlock: isletOpening(unlock)?.type === "start" ? null : unlock,
          },
        ];
      }),
    }))
    .filter((zone) => zone.islets.length > 0);
}
