import { applyState, CHUNK, defaultState } from "@/app/components/browse/state";
import type { BrowseCard, BrowseData, BrowseItem, BrowseListing } from "@/app/components/browse/types";

export function toCard(item: BrowseItem): BrowseCard {
  const { id, kind, slug, href, name, description, art, catalogNo, rarity, fields } = item;
  return { id, kind, slug, href, name, description, art, catalogNo, ...(rarity === undefined ? {} : { rarity }), fields };
}

export function firstListing(data: BrowseData, lang: string): BrowseListing {
  const first = applyState(data.items, defaultState(data.config), data.config, lang);
  const complete = data.items.length <= CHUNK;
  return {
    config: data.config,
    total: first.items.length,
    counts: first.counts,
    cards: complete ? [] : first.items.slice(0, CHUNK).map(toCard),
    everything: complete ? data.items : null,
  };
}
