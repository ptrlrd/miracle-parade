import type { BrowseCard, BrowseListing } from "./types";

export function unlistedItems<T extends Pick<BrowseCard, "href">>(
  items: readonly T[],
  listing: Pick<BrowseListing, "cards" | "everything">,
): T[] {
  if (listing.everything !== null) return [];
  const shown = new Set(listing.cards.map((card) => card.href));
  return items.filter((item) => !shown.has(item.href));
}
