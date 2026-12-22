import { DATA_INDEX_HOME, RETIRED_SECTIONS, RETIRED_TABLES, retiredHref } from "@/lib/retired-tables";

export function isRetiredTable(key: string): boolean {
  return Object.hasOwn(RETIRED_TABLES, key);
}

export function tableHref(key: string): string {
  return isRetiredTable(key) ? retiredHref(RETIRED_TABLES[key]) : DATA_INDEX_HOME;
}

export function tableSectionHref(key: string, section: string): string {
  const own = RETIRED_SECTIONS[`${key}/${section}`];
  if (own) return retiredHref(own);
  return tableHref(key);
}
