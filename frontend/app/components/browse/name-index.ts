import type { BrowseCard, BrowseListing } from "./types";

export function unlistedItems<T extends Pick<BrowseCard, "href">>(
  items: readonly T[],
  listing: Pick<BrowseListing, "cards" | "everything">,
): T[] {
  if (listing.everything !== null) return [];
  const shown = new Set(listing.cards.map((card) => card.href));
  return items.filter((item) => !shown.has(item.href));
}

export function shownItems<T extends Pick<BrowseCard, "href">>(
  listing: { cards: readonly Pick<BrowseCard, "href">[]; everything: readonly T[] | null },
): readonly Pick<BrowseCard, "href">[] {
  return listing.everything ?? listing.cards;
}

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ESCAPES[char]);
}

export function nameIndexHtml(items: readonly Pick<BrowseCard, "href" | "name">[], prefix: string): string {
  return items.map((item) => `<a href="${escapeHtml(prefix + item.href)}">${escapeHtml(item.name)}</a>`).join("");
}
