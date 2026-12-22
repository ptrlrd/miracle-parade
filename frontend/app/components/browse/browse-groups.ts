import type { BrowseCard, BrowseConfig, BrowseCounts } from "./types";

export interface TabGroup {
  tab: string;
  label: string;
  count: number;
  items: BrowseCard[];
}

type Tabbed = BrowseCard & { facets?: Record<string, string[]> };

const tabOf = (item: Tabbed, tabFacet: string) => item.tab ?? item.facets?.[tabFacet]?.[0];

export function groupByTab(
  items: readonly BrowseCard[],
  config: BrowseConfig,
  counts: BrowseCounts,
): TabGroup[] | null {
  const bar = config.bar;
  if (!bar) return null;
  const labels = new Map(
    (config.facets.find((facet) => facet.key === bar.tabFacet)?.options ?? []).map((option) => [
      option.value,
      option.label,
    ]),
  );
  const groups: TabGroup[] = [];
  for (const item of items as readonly Tabbed[]) {
    const tab = tabOf(item, bar.tabFacet);
    if (tab === undefined) return null;
    const last = groups.at(-1);
    if (last && last.tab === tab) {
      last.items.push(item);
    } else {
      groups.push({ tab, label: labels.get(tab) ?? tab, count: 0, items: [item] });
    }
  }
  for (const group of groups) group.count = counts[bar.tabFacet]?.[group.tab] ?? group.items.length;
  return groups;
}
