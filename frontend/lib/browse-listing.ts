import { applyState, CHUNK, defaultState } from "@/app/components/browse/state";
import type { BrowseCard, BrowseConfig, BrowseData, BrowseItem, BrowseListing } from "@/app/components/browse/types";

export function toCard(item: BrowseItem, tabFacet?: string): BrowseCard {
  const { id, kind, slug, href, name, description, art, catalogNo, rarity, scene, pieceIds, chests, fields } = item;
  const tab = tabFacet ? item.facets[tabFacet]?.[0] : item.tab;
  return {
    id,
    kind,
    slug,
    href,
    name,
    description,
    art,
    catalogNo,
    ...(rarity === undefined ? {} : { rarity }),
    ...(tab === undefined ? {} : { tab }),
    ...(scene ? { scene } : {}),
    ...(pieceIds ? { pieceIds } : {}),
    ...(chests ? { chests } : {}),
    fields,
  };
}

export function firstListing(data: BrowseData, lang: string): BrowseListing {
  const first = applyState(data.items, defaultState(data.config), data.config, lang);
  const complete = data.items.length <= CHUNK;
  return {
    config: data.config,
    total: first.items.length,
    counts: first.counts,
    cards: complete ? [] : first.items.slice(0, CHUNK).map((item) => toCard(item, data.config.bar?.tabFacet)),
    everything: complete ? data.items : null,
  };
}

export function toTile(card: BrowseCard, config: BrowseConfig): BrowseCard {
  const shown = new Set(config.plate.flatMap((line) => [...line.left, ...(line.right ? [line.right] : [])]));
  return {
    ...card,
    description: "",
    fields: Object.fromEntries(Object.entries(card.fields).filter(([key]) => shown.has(key))),
  };
}

export const PAGE_SIZE = CHUNK;

export function pageCount(total: number): number {
  return Math.max(1, Math.ceil(total / PAGE_SIZE));
}

export function pageHref(segment: string, page: number): string {
  return page <= 1 ? `/${segment}` : `/${segment}/page/${page}`;
}

export function pageWindow(current: number, pages: number): (number | null)[] {
  if (pages <= 20) return Array.from({ length: pages }, (_, at) => at + 1);
  const wanted = new Set<number>([1, 2, 3, pages - 2, pages - 1, pages, current - 2, current - 1, current, current + 1, current + 2]);
  for (let step = 10; step < pages; step += 10) wanted.add(step);
  const sorted = [...wanted].filter((page) => page >= 1 && page <= pages).sort((a, b) => a - b);
  const out: (number | null)[] = [];
  sorted.forEach((page, at) => {
    if (at > 0 && page - sorted[at - 1] > 1) out.push(null);
    out.push(page);
  });
  return out;
}

export function slicePage(data: BrowseData, lang: string, page: number): { cards: BrowseCard[]; pages: number } {
  const all = applyState(data.items, defaultState(data.config), data.config, lang).items;
  const pages = pageCount(all.length);
  const from = (page - 1) * PAGE_SIZE;
  return { cards: all.slice(from, from + PAGE_SIZE).map((item) => toCard(item, data.config.bar?.tabFacet)), pages };
}
