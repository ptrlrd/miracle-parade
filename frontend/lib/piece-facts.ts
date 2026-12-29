import type { Locale } from "@/i18n/locales";
import { countOf, type ChecklistPiece, type PieceCounts } from "@/lib/checklists";
import {
  buildCraftData,
  materialCatalogOf,
  summarizeCrafts,
  type Craftable,
  type CraftMaterial,
} from "@/lib/crafting";
import type { DataTable } from "@/lib/data-tables";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { shortKey } from "@/lib/profit";
import { countedIn, listingsFromTable } from "@/lib/shop-listing";
import { sameSitePath } from "@/lib/visible-path";
import type { Entity, EntityKind, ExtraDetail, Recipe, Shop, SourceLine } from "@/types/game-data";

const CARD_ROW = "Obtained from";
const SOURCE_ROWS = [CARD_ROW, "How to get"];
const GROWTH_ROWS = [CARD_ROW, "Picked from", "Grown from", "How to get", "Grows on", "Dropped by"];
const GROWN_KINDS: ReadonlySet<EntityKind> = new Set(["crop", "forage"]);
const CRAFTING_SOURCE = "crafting";
const SHOP_SOURCE = "shop";

export interface PieceShop {
  shop: string;
  href?: string;
  price: number;
  currency: string;
  limited?: true;
}

export interface PieceFact {
  craft?: Pick<Craftable, "makes" | "parts">;
  card?: string;
  station?: string;
  shops?: PieceShop[];
  other?: string[];
  grown?: { label: string; value: string };
}

export interface PieceFacts {
  pieces: Record<string, PieceFact>;
  materials: CraftMaterial[];
}

export interface PieceFactsInput {
  recipes: readonly Recipe[];
  materials: readonly Entity[];
  pieces: readonly Entity[];
  shops: readonly Shop[];
  shopTable: DataTable | null | undefined;
  locale: Locale;
}

function extraRow(extra: readonly ExtraDetail[] | undefined, labels: readonly string[]): ExtraDetail | undefined {
  for (const label of labels) {
    const row = extra?.find((each) => each.label.eng === label);
    if (row) return row;
  }
  return undefined;
}

function sourcesOf(entity: Entity): SourceLine[] {
  return "sources" in entity ? (entity.sources?.value ?? []) : [];
}

function isPriced(line: SourceLine): line is SourceLine & Required<Pick<SourceLine, "price" | "currency">> {
  return line.type === SHOP_SOURCE && typeof line.price === "number" && line.price > 0 && Boolean(line.currency);
}

function distinctShops(offers: readonly PieceShop[]): PieceShop[] {
  const best = new Map<string, PieceShop>();
  for (const offer of offers) {
    const key = `${offer.shop}|${offer.currency}`;
    const held = best.get(key);
    const better =
      !held ||
      (Boolean(held.limited) && !offer.limited) ||
      (Boolean(held.limited) === Boolean(offer.limited) && offer.price < held.price);
    if (better) best.set(key, offer);
  }
  return [...best.values()].sort((a, b) => Number(Boolean(a.limited)) - Number(Boolean(b.limited)));
}

function shopReader(input: PieceFactsInput): (entity: Entity) => PieceShop[] {
  const { locale } = input;
  const listings = listingsFromTable(input.shopTable, locale);
  const shopOf = (sectionId: string) =>
    input.shops.find((shop) => shop.stock && sectionId.startsWith(shop.stock.prefix));
  return (entity) => {
    const listed = (listings.get(entity.id) ?? []).filter((listing) => listing.price > 0);
    if (listed.length > 0) {
      return distinctShops(
        listed.map((listing) => {
          const shop = shopOf(listing.sectionId);
          return {
            shop: shop ? localize(shop.name, locale) : listing.shop,
            ...(shop ? { href: entityHref(shop) } : {}),
            price: listing.price,
            currency: listing.currency,
            ...(listing.temporary ? { limited: true as const } : {}),
          };
        }),
      );
    }
    const named = new Map<string, PieceShop>();
    for (const line of sourcesOf(entity).filter(isPriced)) {
      const shop = localize(line.label, locale);
      if (shop && !named.has(shop)) {
        named.set(shop, { shop, price: line.price, currency: countedIn(line.currency, locale) });
      }
    }
    return [...named.values()];
  };
}

export function buildPieceFacts(input: PieceFactsInput): PieceFacts {
  const { locale } = input;
  const crafts = buildCraftData({
    recipes: input.recipes,
    entities: [...input.materials, ...input.pieces],
    shops: null,
    furnitureSets: null,
    locale,
  });
  const recipes = new Map(input.recipes.map((recipe) => [shortKey(recipe.id), recipe]));
  const byOutput = new Map<string, Craftable>();
  for (const craftable of crafts.craftables) {
    if (craftable.output && craftable.type !== "dish" && !byOutput.has(craftable.output)) {
      byOutput.set(craftable.output, craftable);
    }
  }
  const shopsFor = shopReader(input);

  const factFor = (entity: Entity): PieceFact => {
    const shops = shopsFor(entity);
    const sold = shops.length > 0 ? { shops } : {};
    const sources = sourcesOf(entity);
    const craftable = byOutput.get(entity.id);
    if (craftable) {
      const card = localize(extraRow(recipes.get(craftable.key)?.extra, [CARD_ROW])?.value, locale);
      const station = localize(sources.find((line) => line.type === CRAFTING_SOURCE)?.label, locale);
      return {
        craft: { makes: craftable.makes, parts: craftable.parts },
        ...(card ? { card } : {}),
        ...(station ? { station } : {}),
        ...sold,
      };
    }
    if (shops.length > 0) return sold;
    const labels = [...new Set(sources.map((line) => localize(line.label, locale)).filter(Boolean))];
    if (labels.length > 0) return { other: labels };
    const grown = GROWN_KINDS.has(entity.kind);
    const row = extraRow(entity.extra, grown ? GROWTH_ROWS : SOURCE_ROWS);
    const value = localize(row?.value, locale);
    if (!row || !value) return {};
    return grown ? { grown: { label: localize(row.label, locale), value } } : { other: [value] };
  };

  const pieces: Record<string, PieceFact> = {};
  const used = new Set<string>();
  for (const entity of input.pieces) {
    const fact = factFor(entity);
    if (Object.keys(fact).length === 0) continue;
    pieces[entity.id] = fact;
    for (const part of fact.craft?.parts ?? []) used.add(part.key);
  }
  return {
    pieces,
    materials: crafts.materials.filter((material) => used.has(material.key)),
  };
}

function withOwnLink<T extends { href?: string }>(entry: T): T {
  if (entry.href === undefined || (typeof entry.href === "string" && sameSitePath(entry.href))) return entry;
  const plain = { ...entry };
  delete plain.href;
  return plain;
}

export function validPieceFacts(data: unknown): PieceFacts | null {
  const { pieces, materials } = (data ?? {}) as Partial<PieceFacts>;
  if (!pieces || typeof pieces !== "object" || Array.isArray(pieces) || !Array.isArray(materials)) return null;
  const sound =
    materials.every((material) => typeof material?.key === "string" && typeof material.name === "string") &&
    Object.values(pieces).every(
      (fact) =>
        Boolean(fact) &&
        (fact.craft === undefined || Array.isArray(fact.craft?.parts)) &&
        (fact.shops === undefined || Array.isArray(fact.shops)) &&
        (fact.other === undefined || Array.isArray(fact.other)),
    );
  if (!sound) return null;
  return {
    pieces: Object.fromEntries(
      Object.entries(pieces).map(([id, fact]) => [
        id,
        fact.shops ? { ...fact, shops: fact.shops.filter(Boolean).map(withOwnLink) } : fact,
      ]),
    ),
    materials: materials.map(withOwnLink),
  };
}

export type Way = "craft" | "buy" | "other" | "none";

export function wayToGet(fact: PieceFact | undefined): Way {
  if (fact?.craft) return "craft";
  if (fact?.shops && fact.shops.length > 0) return "buy";
  if ((fact?.other && fact.other.length > 0) || fact?.grown) return "other";
  return "none";
}

export interface ChecklistRow {
  piece: ChecklistPiece;
  have: number;
  missing: number;
  fact?: PieceFact;
}

export interface CurrencyTotal {
  currency: string;
  amount: number;
}

export interface ShopGroup {
  shop: string;
  href?: string;
  rows: ChecklistRow[];
  totals: CurrencyTotal[];
}

export interface MaterialLine {
  material: CraftMaterial;
  qty: number;
  neededFor: ChecklistPiece[];
}

export interface ArrangedChecklist {
  craft: ChecklistRow[];
  materials: MaterialLine[];
  buy: ShopGroup[];
  other: ChecklistRow[];
  none: ChecklistRow[];
  done: ChecklistRow[];
}

export function totalsByCurrency(rows: readonly ChecklistRow[]): CurrencyTotal[] {
  const totals = new Map<string, number>();
  for (const { missing, fact } of rows) {
    const offer = fact?.shops?.[0];
    if (!offer || missing === 0) continue;
    totals.set(offer.currency, (totals.get(offer.currency) ?? 0) + Math.ceil(offer.price * missing));
  }
  return [...totals].map(([currency, amount]) => ({ currency, amount }));
}

export function materialsLeft(rows: readonly ChecklistRow[], materials: readonly CraftMaterial[]): MaterialLine[] {
  const missing = rows.filter((row) => row.missing > 0 && row.fact?.craft);
  const catalog = new Map(missing.map((row) => [row.piece.ref, row.fact!.craft!]));
  const { needs } = summarizeCrafts(
    missing.map((row) => ({ key: row.piece.ref, qty: row.missing })),
    catalog,
    materialCatalogOf(materials),
  );
  return needs.map(({ material, qty }) => ({
    material,
    qty,
    neededFor: missing
      .filter((row) => row.fact!.craft!.parts.some((part) => part.key === material.key))
      .map((row) => row.piece),
  }));
}

export function arrangeChecklist(
  pieces: readonly ChecklistPiece[],
  have: PieceCounts,
  haveAtOpen: PieceCounts,
  facts: PieceFacts,
): ArrangedChecklist {
  const arranged: ArrangedChecklist = { craft: [], materials: [], buy: [], other: [], none: [], done: [] };
  const groups = new Map<string, ShopGroup>();
  const all = pieces.map((piece): ChecklistRow => {
    const held = countOf(have, piece);
    const fact = Object.hasOwn(facts.pieces, piece.ref) ? facts.pieces[piece.ref] : undefined;
    return { piece, have: held, missing: piece.qty - held, ...(fact ? { fact } : {}) };
  });
  const missingAtOpen = (row: ChecklistRow) => row.piece.qty - countOf(haveAtOpen, row.piece);
  for (const row of all) {
    if (missingAtOpen(row) === 0) {
      arranged.done.push(row);
      continue;
    }
    const way = wayToGet(row.fact);
    if (way !== "buy") {
      arranged[way].push(row);
      continue;
    }
    const { shop, href } = row.fact!.shops![0];
    const group = groups.get(shop) ?? { shop, ...(href ? { href } : {}), rows: [], totals: [] };
    group.rows.push(row);
    groups.set(shop, group);
  }
  arranged.craft.sort((a, b) => missingAtOpen(b) - missingAtOpen(a));
  arranged.buy = [...groups.values()].map((group) => ({ ...group, totals: totalsByCurrency(group.rows) }));
  arranged.materials = materialsLeft(all, facts.materials);
  return arranged;
}

export function stillMissing(rows: readonly ChecklistRow[]): number {
  return rows.filter((row) => row.missing > 0).length;
}
