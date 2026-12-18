import { hourInRange } from "@/app/components/home/today";
import type {
  BrowseConfig,
  BrowseItem,
  BrowseOption,
  BrowseState,
  BrowseViewMode,
  FoundFilter,
  HourFilter,
} from "./types";

const RESERVED = new Set(["q", "sort", "view", "found", "hour"]);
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
  return { q: "", facets: {}, found: "all", hour: null, sort: config.sorts[0]?.key ?? "catalog", view: "grid" };
}

export function parseState(search: string, config: BrowseConfig): BrowseState {
  const params = new URLSearchParams(search);
  const state = defaultState(config);
  state.q = params.get("q") ?? "";
  const sort = params.get("sort");
  if (sort && config.sorts.some((s) => s.key === sort)) state.sort = sort;
  if (params.get("view") === "list") state.view = "list";
  const found = params.get("found");
  if (found === "yes" || found === "no") state.found = found;
  if (config.hourFilter) state.hour = parseHour(params.get("hour"));
  for (const facet of config.facets) {
    if (RESERVED.has(facet.key)) continue;
    const allowed = new Set(facet.options.map((o) => o.value));
    const picked = [...new Set(params.getAll(facet.key))].filter((v) => allowed.has(v));
    if (picked.length > 0) state.facets[facet.key] = picked;
  }
  return state;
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

export function clearFacet(state: BrowseState, key: string): BrowseState {
  const facets = { ...state.facets };
  delete facets[key];
  return { ...state, facets };
}

export function clearFilters(state: BrowseState): BrowseState {
  return { ...state, q: "", facets: {}, found: "all", hour: null };
}

export function toggleFound(state: BrowseState, value: Exclude<FoundFilter, "all">): BrowseState {
  return { ...state, found: state.found === value ? "all" : value };
}

export function setHour(state: BrowseState, hour: HourFilter): BrowseState {
  return { ...state, hour };
}

export function setView(state: BrowseState, view: BrowseViewMode): BrowseState {
  return { ...state, view };
}

export function activeFilterCount(state: BrowseState): number {
  return (
    Object.values(state.facets).reduce((sum, values) => sum + values.length, 0) +
    (state.found === "all" ? 0 : 1) +
    (state.hour === null ? 0 : 1)
  );
}

export function secondaryFilterCount(state: BrowseState, config: BrowseConfig): number {
  return (
    config.facets
      .filter((facet) => !config.primary.includes(facet.key))
      .reduce((sum, facet) => sum + (state.facets[facet.key]?.length ?? 0), 0) +
    (state.hour === null ? 0 : 1)
  );
}

export function isDefaultQuery(state: BrowseState, config: BrowseConfig): boolean {
  return (
    state.q.trim() === "" &&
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

function matchesQuery(item: BrowseItem, tokens: string[]): boolean {
  return tokens.every((token) => item.search.includes(token));
}

function matchesFacets(item: BrowseItem, state: BrowseState, skip?: string): boolean {
  for (const [key, picked] of Object.entries(state.facets)) {
    if (key === skip || picked.length === 0) continue;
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
): BrowseResult {
  const tokens = normalize(state.q).split(/\s+/).filter(Boolean);
  const hour = config.hourFilter ? resolveHour(state.hour, clockHour) : null;
  const byQuery = all.filter(
    (item) => matchesQuery(item, tokens) && (hour === null || outAtHour(item, hour)),
  );
  const foundOk = (item: BrowseItem) =>
    !isFound || state.found === "all" || isFound(item.id) === (state.found === "yes");

  const counts: BrowseResult["counts"] = {};
  for (const facet of config.facets) {
    const pool = byQuery.filter((item) => foundOk(item) && matchesFacets(item, state, facet.key));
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
    const yes = byFacets.reduce((n, item) => n + (isFound(item.id) ? 1 : 0), 0);
    counts.found = { yes, no: byFacets.length - yes };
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
  return { items, counts };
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
