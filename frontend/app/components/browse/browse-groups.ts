import type { BrowseCard, BrowseConfig, BrowseCounts } from "./types";

export interface TabGroup {
  tab: string;
  label: string;
  count: number;
  items: BrowseCard[];
}

type Tabbed = BrowseCard & { facets?: Record<string, string[]> };

const tabOf = (item: Tabbed, tabFacet: string | undefined) => item.tab ?? (tabFacet ? item.facets?.[tabFacet]?.[0] : undefined);

export function groupByTab(
  items: readonly BrowseCard[],
  config: BrowseConfig,
  counts: BrowseCounts,
): TabGroup[] | null {
  const tabFacet = config.bar?.tabFacet;
  const options = config.groups ?? config.facets.find((facet) => facet.key === tabFacet)?.options;
  if (!config.bar && !config.groups) return null;
  const labels = new Map((options ?? []).map((option) => [option.value, option.label]));
  const groups: TabGroup[] = [];
  for (const item of items as readonly Tabbed[]) {
    const tab = tabOf(item, tabFacet);
    if (tab === undefined) return null;
    const last = groups.at(-1);
    if (last && last.tab === tab) {
      last.items.push(item);
    } else {
      groups.push({ tab, label: labels.get(tab) ?? tab, count: 0, items: [item] });
    }
  }
  for (const group of groups) group.count = (tabFacet && counts[tabFacet]?.[group.tab]) || group.items.length;
  return groups;
}
