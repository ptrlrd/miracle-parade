import type { BrowseCard } from "./types";

export function shownItems<T extends Pick<BrowseCard, "href">>(
  listing: { cards: readonly Pick<BrowseCard, "href">[]; everything: readonly T[] | null },
): readonly Pick<BrowseCard, "href">[] {
  return listing.everything ?? listing.cards;
}
