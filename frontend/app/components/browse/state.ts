import { hourInRange } from "@/app/components/home/today";
import { compactText, compactWords } from "@/lib/search-index";
import type {
  BrowseConfig,
  BrowseItem,
  BrowseOption,
  BrowseState,
  BrowseViewMode,
  FoundChoice,
  HourFilter,
} from "./types";

const THREE_STARS = 3;
const RADIANT_KIND = "critter";

export const FOUND_LABEL = {
  yes: "foundYes",
  no: "foundNo",
  notThree: "foundNotThree",
  radiant: "foundRadiant",
  notRadiant: "foundNotRadiant",
} as const satisfies Record<FoundChoice, string>;

const FOUND_CHOICES = Object.keys(FOUND_LABEL) as FoundChoice[];
const PLAIN_FOUND_CHOICES: readonly FoundChoice[] = ["yes", "no"];
const CHEST_FOUND_CHOICES: readonly FoundChoice[] = ["no"];

export function offeredFoundChoices(creatures: boolean, picked: BrowseState["found"]): FoundChoice[] {
  return FOUND_CHOICES.filter(
    (choice) => creatures || PLAIN_FOUND_CHOICES.includes(choice) || choice === picked,
  );
}

const RESERVED = new Set(["q", "sort", "view", "found", "hour", "grouped"]);
export const CHUNK = 60;
const HOURS_IN_DAY = 24;
export const HOUR_NOW = "now";

export function parseHour(raw: string | null): HourFilter {
  if (raw === HOUR_NOW) return HOUR_NOW;
  if (raw === null || !/^\d{1,2}$/.test(raw)) return null;
  const hour = Number(raw);
  return hour < HOURS_IN_DAY ? hour : null;
}

export function resolveHour(filter: HourFilter, clockHour: number | null): number | null {
  return filter === HOUR_NOW ? clockHour : filter;
}

export function outAtHour(item: Pick<BrowseItem, "hours">, hour: number): boolean {
  return !item.hours?.length || item.hours.some((range) => hourInRange(hour, range));
}

export function defaultState(config: BrowseConfig): BrowseState {
  return { q: "", facets: {}, found: "all", hour: null, sort: config.sorts[0]?.key ?? "catalog", view: "grid", grouped: false };
}

export function parseState(search: string, config: BrowseConfig): BrowseState {
  const params = new URLSearchParams(search);
  const state = defaultState(config);
  state.q = params.get("q") ?? "";
  const sort = params.get("sort");
  if (sort && config.sorts.some((s) => s.key === sort)) state.sort = sort;
  if (params.get("view") === "list") state.view = "list";
  if (config.bar && params.get("grouped") === "1") state.grouped = true;
  const asked = params.get("found");
  const offered: readonly FoundChoice[] = config.chests ? CHEST_FOUND_CHOICES : FOUND_CHOICES;
  state.found = offered.find((choice) => choice === asked) ?? "all";
  if (config.hourFilter) state.hour = parseHour(params.get("hour"));
  for (const facet of config.facets) {
    if (RESERVED.has(facet.key)) continue;
    const allowed = new Set(facet.options.map((o) => o.value));
    const renamed = aliasMap(facet.options);
    const legacy = config.bar?.tabFacet === facet.key ? config.bar.legacy : {};
    const asked = params
      .getAll(facet.key)
      .map((v) => renamed.get(v) ?? v)
      .flatMap((v) => (allowed.has(v) ? [v] : (legacy[v] ?? [])));
    const picked = [...new Set(asked)].filter((v) => allowed.has(v));
    if (picked.length > 0) state.facets[facet.key] = picked;
  }
  return state;
}

function aliasMap(options: readonly BrowseOption[]): Map<string, string> {
  return new Map(options.flatMap((o) => (o.aliases ?? []).map((alias): [string, string] => [alias, o.value])));
}

export function canonicalSearch(search: string, config: BrowseConfig): string {
  const renamed = new Map(
    config.facets.map((facet): [string, Map<string, string>] => [facet.key, aliasMap(facet.options)]),
  );
  const seen = new Set<string>();
  const next = new URLSearchParams();
  for (const [key, value] of new URLSearchParams(search)) {
    const mapped = renamed.get(key)?.size ? (renamed.get(key)?.get(value) ?? value) : value;
    const token = `${key}=${mapped}`;
    if (renamed.get(key)?.size && seen.has(token)) continue;
    seen.add(token);
    next.append(key, mapped);
  }
  const result = next.toString();
  return result === new URLSearchParams(search).toString() ? search : result;
}

export function serializeState(state: BrowseState, config: BrowseConfig): string {
  const params = new URLSearchParams();
  const q = state.q.trim();
  if (q) params.set("q", q);
  for (const facet of config.facets) {
    for (const value of state.facets[facet.key] ?? []) params.append(facet.key, value);
  }
  if (state.found !== "all") params.set("found", state.found);
  if (config.hourFilter && state.hour !== null) params.set("hour", String(state.hour));
  if (state.sort !== (config.sorts[0]?.key ?? "catalog")) params.set("sort", state.sort);
  if (state.view !== "grid") params.set("view", state.view);
  if (config.bar && state.grouped) params.set("grouped", "1");
  return params.toString();
}

export function toggleFacet(state: BrowseState, key: string, value: string): BrowseState {
  const current = state.facets[key] ?? [];
  const next = current.includes(value) ? current.filter((v) => v !== value) : [...current, value];
  const facets = { ...state.facets };
  if (next.length > 0) facets[key] = next;
  else delete facets[key];
  return { ...state, facets };
}

export function pickFacet(state: BrowseState, key: string, value: string): BrowseState {
  return { ...state, facets: { ...state.facets, [key]: [value] } };
}

export function switchSide(
  state: BrowseState,
  facet: string,
  side: string,
  pool: readonly { facets: Record<string, string[]> }[] | null,
): BrowseState {
  const next = pickFacet(state, facet, side);
  if (!pool) return next;
  const present = new Map<string, Set<string>>();
  for (const item of pool) {
    if (!item.facets[facet]?.includes(side)) continue;
    for (const [key, values] of Object.entries(item.facets)) {
      const known = present.get(key) ?? new Set<string>();
      for (const value of values) known.add(value);
      present.set(key, known);
    }
  }
  const facets = { ...next.facets };
  for (const key of Object.keys(facets)) {
    if (key === facet) continue;
    const kept = facets[key].filter((value) => present.get(key)?.has(value));
    if (kept.length > 0) facets[key] = kept;
    else delete facets[key];
  }
  return { ...next, facets };
}

export function clearFacet(state: BrowseState, key: string): BrowseState {
  const facets = { ...state.facets };
  delete facets[key];
  return { ...state, facets };
}

export function clearFilters(state: BrowseState): BrowseState {
  return { ...state, q: "", facets: {}, found: "all", hour: null };
}

export function toggleFound(state: BrowseState, value: FoundChoice): BrowseState {
  return { ...state, found: state.found === value ? "all" : value };
}

export function setHour(state: BrowseState, hour: HourFilter): BrowseState {
  return { ...state, hour };
}

export function setView(state: BrowseState, view: BrowseViewMode): BrowseState {
  return { ...state, view };
}

export function setGrouped(state: BrowseState, grouped: boolean): BrowseState {
  return { ...state, grouped };
}

export function barSelection(
  state: BrowseState,
  config: BrowseConfig,
): { category: string | null; tabs: string[] } {
  const bar = config.bar;
  if (!bar) return { category: null, tabs: [] };
  const tabs = state.facets[bar.tabFacet] ?? [];
  const direct = state.facets[bar.categoryFacet]?.[0] ?? null;
  const owner = tabs.length > 0 ? bar.categories.find((category) => category.tabs.includes(tabs[0])) : undefined;
  return { category: direct ?? owner?.value ?? null, tabs };
}

export function pickCategory(state: BrowseState, config: BrowseConfig, category: string | null): BrowseState {
  const bar = config.bar;
  if (!bar) return state;
  const facets = { ...state.facets };
  delete facets[bar.tabFacet];
  if (category) facets[bar.categoryFacet] = [category];
  else delete facets[bar.categoryFacet];
  return { ...state, facets };
}

export function pickTab(state: BrowseState, config: BrowseConfig, tab: string): BrowseState {
  const bar = config.bar;
  if (!bar) return state;
  const facets = { ...state.facets };
  delete facets[bar.categoryFacet];
  facets[bar.tabFacet] = [tab];
  return { ...state, facets };
}

export function activeFilterCount(state: BrowseState): number {
  return (
    Object.values(state.facets).reduce((sum, values) => sum + values.length, 0) +
    (state.found === "all" ? 0 : 1) +
    (state.hour === null ? 0 : 1)
  );
}

export function panelFilterCount(state: BrowseState, config: BrowseConfig): number {
  const barKeys = new Set(config.facets.filter((facet) => facet.bar).map((facet) => facet.key));
  return (
    Object.entries(state.facets)
      .filter(([key]) => !barKeys.has(key))
      .reduce((sum, [, values]) => sum + values.length, 0) +
    (state.found === "all" || config.chests ? 0 : 1) +
    (state.hour === null ? 0 : 1)
  );
}

export function secondaryFilterCount(state: BrowseState, config: BrowseConfig): number {
  return (
    config.facets
      .filter((facet) => !facet.bar && !config.primary.includes(facet.key))
      .reduce((sum, facet) => sum + (state.facets[facet.key]?.length ?? 0), 0) +
    (state.hour === null ? 0 : 1)
  );
}

export function isDefaultQuery(state: BrowseState, config: BrowseConfig): boolean {
  return (
    state.q.trim() === "" &&
    !state.grouped &&
    activeFilterCount(state) === 0 &&
    state.sort === (config.sorts[0]?.key ?? "catalog")
  );
}

export function hasFilters(state: BrowseState): boolean {
  return state.q.trim() !== "" || activeFilterCount(state) > 0;
}

function normalize(text: string): string {
  return text.normalize("NFKD").toLowerCase().trim();
}

const compacted = new WeakMap<BrowseItem, string>();

function compactSearch(item: BrowseItem): string {
  let held = compacted.get(item);
  if (held === undefined) {
    held = compactText(item.search);
    compacted.set(item, held);
  }
  return held;
}

function matchesQuery(item: BrowseItem, tokens: string[], words: string[]): boolean {
  if (tokens.every((token) => item.search.includes(token))) return true;
  return words.length > 0 && words.every((word) => compactSearch(item).includes(word));
}

function matchesFacets(item: BrowseItem, state: BrowseState, skip?: ReadonlySet<string>): boolean {
  for (const [key, picked] of Object.entries(state.facets)) {
    if (skip?.has(key) || picked.length === 0) continue;
    const own = item.facets[key] ?? [];
    if (!picked.some((value) => own.includes(value))) return false;
  }
  return true;
}

function compare(a: BrowseItem, b: BrowseItem, field: string, dir: 1 | -1, lang: string): number {
  const x = a.sort[field] ?? null;
  const y = b.sort[field] ?? null;
  if (x === null || y === null) {
    if (x === y) return 0;
    return x === null ? 1 : -1;
  }
  if (typeof x === "number" && typeof y === "number") return (x - y) * dir;
  return String(x).localeCompare(String(y), lang, { numeric: true, sensitivity: "base" }) * dir;
}

export const LONG_FACET = 8;

export function offeredOptions(
  options: readonly BrowseOption[],
  counts: Readonly<Record<string, number>> | undefined,
  picked: readonly string[],
): BrowseOption[] {
  if (options.length <= LONG_FACET || !counts) return [...options];
  return options.filter((option) => picked.includes(option.value) || (counts[option.value] ?? 0) > 0);
}

export interface BrowseResult {
  items: BrowseItem[];
  counts: Record<string, Record<string, number>>;
}

export function applyState(
  all: readonly BrowseItem[],
  state: BrowseState,
  config: BrowseConfig,
  lang = "en",
  isFound?: (id: string) => boolean,
  clockHour: number | null = null,
  starLevel?: (id: string) => number,
  isRadiant?: (id: string) => boolean,
): BrowseResult {
  const tokens = normalize(state.q).split(/\s+/).filter(Boolean);
  const words = compactWords(state.q);
  const hour = config.hourFilter ? resolveHour(state.hour, clockHour) : null;
  const byQuery = all.filter(
    (item) =>
      (tokens.length > 0 || !item.variant) &&
      matchesQuery(item, tokens, words) &&
      (hour === null || outAtHour(item, hour)),
  );
  const belowThree = (id: string) => (starLevel?.(id) ?? 0) < THREE_STARS;
  const foundTests: Record<FoundChoice, (item: BrowseItem) => boolean> = {
    yes: ({ id }) => Boolean(isFound?.(id)),
    no: ({ id }) => !isFound?.(id),
    notThree: ({ id }) => Boolean(isFound?.(id)) && belowThree(id),
    radiant: ({ id, kind }) => Boolean(isFound?.(id)) && kind === RADIANT_KIND && Boolean(isRadiant?.(id)),
    notRadiant: ({ id, kind }) => Boolean(isFound?.(id)) && kind === RADIANT_KIND && !isRadiant?.(id),
  };
  const foundOk = (item: BrowseItem) =>
    !isFound || state.found === "all" || foundTests[state.found](item);

  const barKeys = new Set(config.facets.filter((facet) => facet.bar).map((facet) => facet.key));
  const counts: BrowseResult["counts"] = {};
  for (const facet of config.facets) {
    const skip = facet.bar ? barKeys : new Set([facet.key]);
    const pool = byQuery.filter((item) => foundOk(item) && matchesFacets(item, state, skip));
    const tally: Record<string, number> = {};
    for (const option of facet.options) tally[option.value] = 0;
    for (const item of pool) {
      for (const value of item.facets[facet.key] ?? []) {
        if (value in tally) tally[value] += 1;
      }
    }
    counts[facet.key] = tally;
  }

  const byFacets = byQuery.filter((item) => matchesFacets(item, state));
  if (isFound) {
    counts.found = Object.fromEntries(
      FOUND_CHOICES.map((choice) => [choice, byFacets.filter(foundTests[choice]).length]),
    );
  }
  const items = byFacets.filter(foundOk);
  const sort = config.sorts.find((s) => s.key === state.sort) ?? config.sorts[0];
  if (sort) {
    const order = new Map(all.map((item, index) => [item.id, index]));
    const dir = sort.dir === "desc" ? -1 : 1;
    items.sort(
      (a, b) =>
        compare(a, b, sort.field, dir, lang) || (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0),
    );
  }
  return { items: state.grouped ? groupedByTab(items, config) : items, counts };
}

export function tabOrder(config: BrowseConfig): string[] {
  return config.bar?.categories.flatMap((category) => category.tabs) ?? [];
}

export function groupedByTab(items: BrowseItem[], config: BrowseConfig): BrowseItem[] {
  const bar = config.bar;
  if (!bar) return items;
  const order = new Map(tabOrder(config).map((tab, index) => [tab, index]));
  const rank = (item: BrowseItem) => order.get(item.facets[bar.tabFacet]?.[0] ?? "") ?? order.size;
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => rank(a.item) - rank(b.item) || a.index - b.index)
    .map((entry) => entry.item);
}

export function nextSortForField(
  config: BrowseConfig,
  current: string,
  field: string,
): string | null {
  const options = config.sorts.filter((s) => s.field === field);
  if (options.length === 0) return null;
  const active = options.find((s) => s.key === current);
  if (!active) return (options.find((s) => s.dir === "asc") ?? options[0]).key;
  const flipped = options.find((s) => s.dir !== active.dir);
  return (flipped ?? active).key;
}
