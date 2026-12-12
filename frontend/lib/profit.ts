import type { Locale } from "@/i18n/locales";
import type { DataCell, DataItem, DataTable } from "@/lib/data-tables";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { normalizeQuery } from "@/lib/search-index";
import type {
  Critter,
  Crop,
  EntityKind,
  ExtraDetail,
  Forage,
  Furniture,
  Recipe,
} from "@/types/game-data";

export const SELL_CATEGORIES = ["fish", "bug", "critter", "crop", "forage", "dish", "furniture"] as const;
export type SellCategory = (typeof SELL_CATEGORIES)[number];

export const STAR_GRADES = [1, 2, 3] as const;
export type Stars = (typeof STAR_GRADES)[number];

export interface Sellable {
  key: string;
  name: string;
  category: SellCategory;
  kind: EntityKind;
  href: string;
  icon?: string;
  price?: number;
  starPrices?: number[];
  market?: boolean;
  range?: PriceRange;
}

export interface PriceRange {
  low: number;
  high?: number;
}

export interface DishPrice extends PriceRange {
  fixed: boolean;
}

export interface SaleLine {
  key: string;
  qty: number;
  stars: Stars;
}

export interface Sale {
  lines: SaleLine[];
  market: number;
}

export const MARKET_MIN = 50;
export const MARKET_MAX = 200;
export const MARKET_BASE = 100;
export const MARKET_STEP = 5;
export const MAX_SALE_QTY = 9999;
export const MAX_SALE_LINES = 150;
export const SALE_PARAM = "sell";
export const MARKET_PARAM = "market";

export const EMPTY_SALE: Sale = { lines: [], market: MARKET_BASE };

export const STAR_PRICES = "sell price by stars";
const MARKET_RANGE = "greenmarket price range";
const CROP_LABEL = "crop";
const FEASTS = { id: "miracle-feasts", column: "feast" } as const;
const DISHES = { id: "dishes", column: "dish" } as const;

export type SellCatalog = ReadonlyMap<string, Sellable>;

export function sellCatalogOf(items: readonly Sellable[]): SellCatalog {
  const catalog = new Map<string, Sellable>();
  for (const item of items) if (!catalog.has(item.key)) catalog.set(item.key, item);
  return catalog;
}

export function shortKey(id: string): string {
  return id.slice(id.indexOf(".") + 1);
}

export function parseStarPrices(text: string): number[] {
  const prices: number[] = [];
  for (const match of text.matchAll(/(★+)\s*(\d[\d,]*)/g)) {
    prices[match[1].length - 1] = Number(match[2].replace(/,/g, ""));
  }
  const complete = prices.length > 0 && Array.from(prices).every((price) => price !== undefined);
  return complete ? prices.slice(0, STAR_GRADES.length) : [];
}

function extraText(extra: readonly ExtraDetail[] | undefined, label: string): string | undefined {
  return extra?.find((row) => (row.label.eng ?? "").trim().toLowerCase() === label)?.value.eng;
}

function known(price: number | null | undefined): { price?: number } {
  return typeof price === "number" && Number.isFinite(price) ? { price } : {};
}

function cellItems(cell: DataCell): DataItem[] {
  return Array.isArray(cell) ? cell : [];
}

function numberCell(cell: DataCell): number | undefined {
  return typeof cell === "number" && Number.isFinite(cell) ? cell : undefined;
}

function rowsOf(cooking: DataTable | null | undefined, id: string) {
  return cooking?.sections.find((each) => each.id === id)?.rows ?? [];
}

export function dishPrices(cooking: DataTable | null | undefined): Map<string, DishPrice> {
  const prices = new Map<string, DishPrice>();
  const keep = (cell: DataCell, price: DishPrice) => {
    for (const dish of cellItems(cell)) {
      if (dish.ref && !prices.has(dish.ref)) prices.set(dish.ref, price);
    }
  };
  for (const row of rowsOf(cooking, FEASTS.id)) {
    const price = numberCell(row.price);
    if (price !== undefined) keep(row[FEASTS.column], { low: price, high: price, fixed: true });
  }
  for (const row of rowsOf(cooking, DISHES.id)) {
    const low = numberCell(row.priceLow);
    const high = numberCell(row.priceHigh);
    if (low !== undefined) {
      keep(row[DISHES.column], { low, ...(high === undefined ? {} : { high }), fixed: false });
    }
  }
  return prices;
}

function dishPriced(price: DishPrice | undefined): Pick<Sellable, "price" | "range"> {
  if (!price) return {};
  if (price.fixed) return { price: price.low };
  return { range: { low: price.low, ...(price.high === undefined ? {} : { high: price.high }) } };
}

export interface SellableInput {
  critters: readonly Critter[];
  crops: readonly Crop[];
  forage: readonly Forage[];
  furniture: readonly Furniture[];
  recipes: readonly Recipe[];
  cooking: DataTable | null | undefined;
  locale: Locale;
}

export function buildSellables(input: SellableInput): Sellable[] {
  const { locale } = input;
  const cooked = dishPrices(input.cooking);
  const described = (entity: Critter | Crop | Forage | Furniture | Recipe) => ({
    key: shortKey(entity.id),
    name: localize(entity.name, locale),
    kind: entity.kind,
    href: entityHref(entity),
    ...(entity.icon ? { icon: entity.icon } : {}),
  });
  const marketable = (entity: Crop | Forage) =>
    extraText(entity.extra, MARKET_RANGE) ? { market: true } : {};

  return [
    ...input.critters.map((entity): Sellable => {
      const starPrices = parseStarPrices(extraText(entity.extra, STAR_PRICES) ?? "");
      return {
        ...described(entity),
        category: entity.category,
        ...known(entity.sellPrice?.value ?? starPrices[0]),
        ...(starPrices.length > 1 ? { starPrices } : {}),
      };
    }),
    ...input.crops.map(
      (entity): Sellable => ({
        ...described(entity),
        category: "crop",
        ...known(entity.sellPrice?.value),
        ...marketable(entity),
      }),
    ),
    ...input.forage.map((entity): Sellable => {
      const farmed = extraText(entity.extra, CROP_LABEL) !== undefined;
      return {
        ...described(entity),
        category: farmed ? "crop" : "forage",
        ...known(entity.sellPrice?.value),
        ...(farmed ? marketable(entity) : {}),
      };
    }),
    ...input.recipes
      .filter((entity) => !entity.output && entity.materials.length === 0)
      .map(
        (entity): Sellable => ({
          ...described(entity),
          category: "dish",
          ...dishPriced(cooked.get(entity.id)),
        }),
      ),
    ...input.furniture.map(
      (entity): Sellable => ({
        ...described(entity),
        category: "furniture",
        ...known(entity.sellPrice?.value),
      }),
    ),
  ];
}

export function clampMarket(value: number): number {
  if (!Number.isFinite(value)) return MARKET_BASE;
  return Math.min(MARKET_MAX, Math.max(MARKET_MIN, Math.round(value)));
}

export function clampQty(value: number, most: number = MAX_SALE_QTY): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(most, Math.max(1, Math.floor(value)));
}

export function basePrice(item: Sellable, stars: Stars = 1): number | undefined {
  return item.starPrices?.[stars - 1] ?? item.price;
}

export function unitPrice(item: Sellable, stars: Stars, market: number): number | undefined {
  const base = basePrice(item, stars);
  if (base === undefined) return undefined;
  return item.market ? Math.round((base * clampMarket(market)) / MARKET_BASE) : base;
}

export interface SaleRow {
  line: SaleLine;
  item: Sellable;
  unit?: number;
  total?: number;
  range?: PriceRange;
}

export interface SaleSummary {
  rows: SaleRow[];
  total: number;
  pieces: number;
  unknownPieces: number;
  marketLines: number;
  rangePieces: number;
  range?: PriceRange;
}

function addRange(sum: PriceRange | undefined, more: PriceRange): PriceRange {
  const low = (sum?.low ?? 0) + more.low;
  if (more.high === undefined || (sum && sum.high === undefined)) return { low };
  return { low, high: (sum?.high ?? 0) + more.high };
}

function timesRange(range: PriceRange, qty: number): PriceRange {
  return range.high === undefined ? { low: range.low * qty } : { low: range.low * qty, high: range.high * qty };
}

export function summarizeSale(sale: Sale, catalog: SellCatalog): SaleSummary {
  const summary: SaleSummary = {
    rows: [],
    total: 0,
    pieces: 0,
    unknownPieces: 0,
    marketLines: 0,
    rangePieces: 0,
  };
  for (const line of sale.lines) {
    const item = catalog.get(line.key);
    if (!item) continue;
    const unit = unitPrice(item, line.stars, sale.market);
    summary.pieces += line.qty;
    if (item.market) summary.marketLines += 1;
    if (unit === undefined && item.range) {
      const range = timesRange(item.range, line.qty);
      summary.rangePieces += line.qty;
      summary.range = addRange(summary.range, range);
      summary.rows.push({ line, item, range });
      continue;
    }
    if (unit === undefined) {
      summary.unknownPieces += line.qty;
      summary.rows.push({ line, item });
      continue;
    }
    const total = unit * line.qty;
    summary.total += total;
    summary.rows.push({ line, item, unit, total });
  }
  return summary;
}

export function addToSale(sale: Sale, key: string, qty = 1): Sale {
  const held = sale.lines.find((line) => line.key === key);
  if (held) return setSaleQty(sale, key, held.qty + qty);
  if (sale.lines.length >= MAX_SALE_LINES) return sale;
  return { ...sale, lines: [...sale.lines, { key, qty: clampQty(qty), stars: 1 }] };
}

export function setSaleQty(sale: Sale, key: string, qty: number): Sale {
  return {
    ...sale,
    lines: sale.lines.map((line) => (line.key === key ? { ...line, qty: clampQty(qty) } : line)),
  };
}

export function setSaleStars(sale: Sale, key: string, stars: Stars): Sale {
  return {
    ...sale,
    lines: sale.lines.map((line) => (line.key === key ? { ...line, stars } : line)),
  };
}

export function removeFromSale(sale: Sale, key: string): Sale {
  return { ...sale, lines: sale.lines.filter((line) => line.key !== key) };
}

export function encodeSale(lines: readonly SaleLine[]): string {
  return lines
    .map((line) => `${line.key}.${line.qty}${line.stars > 1 ? `.${line.stars}` : ""}`)
    .join("_");
}

export function decodeSale(text: string | null | undefined, catalog: SellCatalog): SaleLine[] {
  const lines: SaleLine[] = [];
  for (const entry of (text ?? "").split("_")) {
    const found = /^([A-Za-z0-9-]+)\.(\d{1,5})(?:\.([23]))?$/.exec(entry);
    const item = found ? catalog.get(found[1]) : undefined;
    if (!found || !item || lines.length >= MAX_SALE_LINES) continue;
    if (lines.some((line) => line.key === item.key)) continue;
    const stars = Math.min(Number(found[3] ?? 1), item.starPrices?.length ?? 1) as Stars;
    lines.push({ key: item.key, qty: clampQty(Number(found[2])), stars });
  }
  return lines;
}

export function readSale(params: URLSearchParams, catalog: SellCatalog): Sale {
  const market = params.get(MARKET_PARAM);
  return {
    lines: decodeSale(params.get(SALE_PARAM), catalog),
    market: market === null ? MARKET_BASE : clampMarket(Number(market)),
  };
}

export function writeSale(params: URLSearchParams, sale: Sale): void {
  if (sale.lines.length > 0) params.set(SALE_PARAM, encodeSale(sale.lines));
  else params.delete(SALE_PARAM);
  if (sale.market === MARKET_BASE) params.delete(MARKET_PARAM);
  else params.set(MARKET_PARAM, String(sale.market));
}

export interface BestSellers {
  category: SellCategory;
  items: Sellable[];
}

export function bestSellers(items: readonly Sellable[], count: number): BestSellers[] {
  return SELL_CATEGORIES.flatMap((category) => {
    const ranked = items
      .filter((item) => item.category === category && item.price !== undefined)
      .sort((a, b) => b.price! - a.price! || a.name.localeCompare(b.name))
      .slice(0, count);
    return ranked.length > 0 ? [{ category, items: ranked }] : [];
  });
}

export interface NamedEntry<T> {
  item: T;
  name: string;
}

export function prepareNames<T extends { name: string }>(items: readonly T[]): NamedEntry<T>[] {
  return items.map((item) => ({ item, name: normalizeQuery(item.name) }));
}

export function matchNames<T>(
  index: readonly NamedEntry<T>[],
  query: string,
  keep: (item: T) => boolean = () => true,
): T[] {
  const q = normalizeQuery(query);
  const parts = q.split(" ").filter(Boolean);
  const hits = index.filter(
    (entry) => keep(entry.item) && parts.every((part) => entry.name.includes(part)),
  );
  if (!q) return hits.map((entry) => entry.item);
  const rank = (entry: NamedEntry<T>) => (entry.name === q ? 0 : entry.name.startsWith(q) ? 1 : 2);
  return hits
    .map((entry, at) => ({ entry, at }))
    .sort((a, b) => rank(a.entry) - rank(b.entry) || a.at - b.at)
    .map((hit) => hit.entry.item);
}
