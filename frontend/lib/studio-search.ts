export type StudioSort = "game" | "name" | "worn";
export const STUDIO_SORTS: readonly StudioSort[] = ["game", "name", "worn"];

export interface SearchEntry {
  key: string;
  kind: "set" | "piece";
  group: string;
  id: number | null;
  name: string;
  names: readonly string[];
  order: number;
}

export interface SearchGroup<T extends SearchEntry> {
  group: string;
  entries: T[];
}

const MARKS = /\p{M}/gu;
const SPACES = /\s+/g;
const DIGITS = /^\d{1,12}$/;

export function foldText(text: string): string {
  return text
    .normalize("NFKC")
    .toLocaleLowerCase("en")
    .normalize("NFD")
    .replace(MARKS, "")
    .normalize("NFC")
    .replace(SPACES, " ")
    .trim();
}

export function matches(query: string, entry: Pick<SearchEntry, "id" | "names">): boolean {
  const folded = foldText(query);
  if (!folded) return true;
  if (DIGITS.test(folded) && entry.id !== null && String(entry.id).startsWith(folded)) return true;
  return entry.names.some((name) => foldText(name).includes(folded));
}

export function searchEntries<T extends SearchEntry>(
  query: string,
  entries: readonly T[],
  groupOrder: readonly string[],
): { total: number; groups: SearchGroup<T>[] } {
  const found = entries.filter((entry) => matches(query, entry));
  const exact = DIGITS.test(foldText(query))
    ? found.filter((entry) => String(entry.id) === foldText(query))
    : [];
  const hits = exact.length > 0 ? exact : found;
  const groups = groupOrder
    .map((group) => ({ group, entries: hits.filter((entry) => entry.group === group) }))
    .filter((group) => group.entries.length > 0);
  return { total: groups.reduce((sum, group) => sum + group.entries.length, 0), groups };
}

export function sortEntries<T extends SearchEntry>(
  entries: readonly T[],
  sort: StudioSort,
  locale: string,
  isWorn: (entry: T) => boolean,
): T[] {
  const collator = new Intl.Collator(locale, { sensitivity: "base", numeric: true });
  const byGame = (a: T, b: T) => a.order - b.order;
  const sorted = [...entries];
  if (sort === "name") sorted.sort((a, b) => collator.compare(a.name, b.name) || byGame(a, b));
  else if (sort === "worn") sorted.sort((a, b) => Number(isWorn(b)) - Number(isWorn(a)) || byGame(a, b));
  else sorted.sort(byGame);
  return sorted;
}
