import { applyState, CHUNK, isDefaultQuery } from "./state";
import type {
  BrowseCard,
  BrowseConfig,
  BrowseCounts,
  BrowseItem,
  BrowseListing,
  BrowseState,
} from "./types";

export function needsFullList(
  listing: BrowseListing,
  state: BrowseState,
  config: BrowseConfig,
  tracking: boolean,
): boolean {
  return listing.everything === null && (tracking || !isDefaultQuery(state, config));
}

export interface ListView {
  everything: readonly BrowseItem[] | null;
  items: BrowseCard[];
  counts: BrowseCounts;
  total: number;
  matches: number;
}

export function listView(
  listing: BrowseListing,
  index: readonly BrowseItem[] | null,
  state: BrowseState,
  config: BrowseConfig,
  lang: string,
  isFound?: (id: string) => boolean,
  clockHour: number | null = null,
  starLevel?: (id: string) => number,
  isRadiant?: (id: string) => boolean,
): ListView {
  const everything = listing.everything ?? index;
  if (!everything) {
    return {
      everything: null,
      items: listing.cards,
      counts: listing.counts,
      total: listing.total,
      matches: listing.total,
    };
  }
  const { items, counts } = applyState(everything, state, config, lang, isFound, clockHour, starLevel, isRadiant);
  return { everything, items, counts, total: everything.filter((item) => !item.variant).length, matches: items.length };
}

export type ListPhase = "ready" | "waiting" | "failed";

export function listPhase(needsIndex: boolean, everything: unknown, failed: boolean): ListPhase {
  if (!needsIndex || everything) return "ready";
  return failed ? "failed" : "waiting";
}

export function canShowMore(phase: ListPhase, more: boolean): boolean {
  return more && phase !== "failed";
}

export function nextShownCount(haveFullList: boolean, count: number, available: number): number | null {
  if (!haveFullList && count > available) return null;
  return count + CHUNK;
}
