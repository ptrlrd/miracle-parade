import type { Locale } from "@/i18n/locales";
import type { ShownCell, ShownItem } from "@/lib/data-view";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import type { Entity, Neighbor } from "@/types/game-data";

function tile(entity: Entity, locale: Locale, anchor = ""): ShownItem {
  return {
    name: localize(entity.name, locale),
    href: `${entityHref(entity)}${anchor}`,
    ...(entity.icon ? { icon: entity.icon } : {}),
  };
}

export function houseRequestRows(
  neighbors: readonly Neighbor[],
  byId: ReadonlyMap<string, Entity>,
  locale: Locale,
  seeAll: (count: number) => string,
): ShownCell[][] {
  return neighbors.flatMap((neighbor) => {
    const request = neighbor.houseRequest?.value;
    if (!request) return [];
    const buy = byId.get(request.buy.entity.id);
    const craft = byId.get(request.craft.entity.id);
    return [
      [
        [tile(neighbor, locale, "#house-setup")],
        localize(request.questName, locale),
        buy ? [tile(buy, locale)] : null,
        request.buy.price,
        craft ? [tile(craft, locale)] : null,
        [
          { name: localize(request.category.prepare, locale) },
          { name: seeAll(request.category.qualifying.length), href: `/furniture?request=${request.category.kind}` },
        ],
      ],
    ];
  });
}
