import { MEETING_ROW } from "@/lib/source-details";
import type { Entity, Localized, Neighbor } from "@/types/game-data";

const NEIGHBOR_PAGE = /\/neighbors\/([a-z0-9-]+)(#[\w-]+)?$/;

export interface Meeting {
  neighbor: Neighbor;
  anchor: string;
  text: Localized;
}

export function meetingsOf(entity: Pick<Entity, "extra">, neighbors: readonly Neighbor[]): Meeting[] {
  return (entity.extra ?? []).flatMap((row) => {
    if (row.label.eng !== MEETING_ROW) return [];
    const [, slug, anchor = ""] = NEIGHBOR_PAGE.exec(row.href ?? "") ?? [];
    const neighbor = neighbors.find((each) => each.slug === slug);
    return neighbor ? [{ neighbor, anchor, text: row.value }] : [];
  });
}
