import type { Locale } from "@/i18n/locales";
import type { DataCell, DataItem, DataTable } from "@/lib/data-tables";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { clampQty, shortKey } from "@/lib/profit";
import { normalizeQuery } from "@/lib/search-index";
import { tableSectionHref } from "@/lib/table-href";
import type { Entity, EntityKind, ExtraDetail, Localized, Recipe } from "@/types/game-data";

export const CRAFT_TYPES = ["furniture", "dish", "other"] as const;
export type CraftType = (typeof CRAFT_TYPES)[number];

export interface ShopOffer {
  price: number;
  label: string;
  href: string;
}

export interface CraftMaterial {
  key: string;
  name: string;
  kind?: EntityKind;
  category?: string;
  href?: string;
  icon?: string;
  shop?: ShopOffer;
}

export interface CraftPart {
  key: string;
  qty: number;
}

export interface Craftable {
  key: string;
  name: string;
  type: CraftType;
  kind: EntityKind;
  href: string;
  icon?: string;
  makes: number;
  output?: string;
  parts: CraftPart[];
}

export interface CraftSet {
  key: string;
  name: string;
  size: number;
  pieces: string[];
}

export interface CraftData {
  craftables: Craftable[];
  materials: CraftMaterial[];
  sets: CraftSet[];
}

export interface CraftLine {
  key: string;
  qty: number;
}

export const MAX_CRAFT_QTY = 999;
export const MAX_CRAFT_LINES = 120;
export const CRAFT_PARAM = "craft";
export const SHOP_CURRENCY = "Dough";

const INGREDIENTS = "ingredients";
const NAMED_KINDS: EntityKind[] = ["crop", "forage", "critter"];

function isLocalized(cell: DataCell): cell is Localized {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell);
}

function cellItems(cell: DataCell): DataItem[] {
  return Array.isArray(cell) ? cell : [];
}

function extraValue(extra: readonly ExtraDetail[] | undefined, label: string): Localized | undefined {
  return extra?.find((row) => (row.label.eng ?? "").trim().toLowerCase() === label)?.value;
}

function plusParts(text: string): string[] {
  return text
    .split("+")
    .map((part) => part.trim().replace(/\s+/g, " "))
    .filter(Boolean);
}

export function shopOffers(shops: DataTable | null | undefined, locale: Locale): Map<string, ShopOffer> {
  const offers = new Map<string, ShopOffer>();
  const offer = (key: string, next: ShopOffer) => {
    const held = offers.get(key);
    if (!held || next.price < held.price) offers.set(key, next);
  };
  for (const section of shops?.sections ?? []) {
    const label = localize(section.title, locale);
    const href = tableSectionHref("shops", section.id);
    for (const row of section.rows) {
      if (typeof row.price !== "number") continue;
      if (!isLocalized(row.currency) || row.currency.eng !== SHOP_CURRENCY) continue;
      for (const item of cellItems(row.item)) {
        const price = row.price / (item.qty && item.qty > 0 ? item.qty : 1);
        if (item.ref) offer(item.ref, { price, label, href });
        const plain = normalizeQuery(item.name?.eng ?? "");
        if (plain) offer(`name:${plain}`, { price, label, href });
      }
    }
  }
  return offers;
}

export interface CraftInput {
  recipes: readonly Recipe[];
  entities: readonly Entity[];
  shops: DataTable | null | undefined;
  furnitureSets: DataTable | null | undefined;
  locale: Locale;
}

export function buildCraftData(input: CraftInput): CraftData {
  const { locale } = input;
  const byId = new Map(input.entities.map((entity) => [entity.id, entity]));
  const named = new Map<string, Entity>();
  for (const entity of input.entities) {
    const plain = normalizeQuery(entity.name.eng ?? "");
    if (plain && NAMED_KINDS.includes(entity.kind) && !named.has(plain)) named.set(plain, entity);
  }
  const offers = shopOffers(input.shops, locale);
  const materials = new Map<string, CraftMaterial>();

  const entityMaterial = (entity: Entity): string => {
    if (!materials.has(entity.id)) {
      const shop = offers.get(entity.id) ?? offers.get(`name:${normalizeQuery(entity.name.eng ?? "")}`);
      materials.set(entity.id, {
        key: entity.id,
        name: localize(entity.name, locale),
        kind: entity.kind,
        href: entityHref(entity),
        ...("category" in entity && entity.category ? { category: entity.category } : {}),
        ...(entity.icon ? { icon: entity.icon } : {}),
        ...(shop ? { shop } : {}),
      });
    }
    return entity.id;
  };

  const plainMaterial = (english: string, shown: string): string => {
    const plain = normalizeQuery(english);
    const entity = named.get(plain);
    if (entity) return entityMaterial(entity);
    const key = `name:${plain}`;
    if (!materials.has(key)) {
      const shop = offers.get(key);
      materials.set(key, { key, name: shown, ...(shop ? { shop } : {}) });
    }
    return key;
  };

  const summed = (parts: CraftPart[]): CraftPart[] => {
    const totals = new Map<string, number>();
    for (const part of parts) totals.set(part.key, (totals.get(part.key) ?? 0) + part.qty);
    return [...totals].map(([key, qty]) => ({ key, qty }));
  };

  const craftables: Craftable[] = [];
  const byOutput = new Map<string, string>();
  for (const recipe of input.recipes) {
    const made = recipe.output ? byId.get(recipe.output.id) : undefined;
    const shown = made ?? recipe;
    const described = {
      key: shortKey(recipe.id),
      name: localize(shown.name, locale),
      kind: shown.kind,
      href: entityHref(shown),
      ...((shown.icon ?? recipe.icon) ? { icon: shown.icon ?? recipe.icon } : {}),
      makes: Math.max(1, recipe.outputQty || 1),
      ...(made ? { output: made.id } : {}),
    };
    if (recipe.materials.length > 0) {
      const parts = recipe.materials.flatMap((material): CraftPart[] => {
        const entity = byId.get(material.item.id);
        return entity && material.qty > 0 ? [{ key: entityMaterial(entity), qty: material.qty }] : [];
      });
      if (parts.length < recipe.materials.length) continue;
      craftables.push({
        ...described,
        type: made?.kind === "furniture" ? "furniture" : "other",
        parts: summed(parts),
      });
      if (made && !byOutput.has(made.id)) byOutput.set(made.id, described.key);
      continue;
    }
    const ingredients = extraValue(recipe.extra, INGREDIENTS);
    const english = plusParts(ingredients?.eng ?? "");
    if (english.length === 0) continue;
    const local = plusParts(localize(ingredients, locale));
    const aligned = local.length === english.length;
    craftables.push({
      ...described,
      type: "dish",
      parts: summed(
        english.map((name, at) => ({ key: plainMaterial(name, aligned ? local[at] : name), qty: 1 })),
      ),
    });
  }

  const sets: CraftSet[] = [];
  for (const section of input.furnitureSets?.sections ?? []) {
    for (const row of section.rows) {
      if (!isLocalized(row.set)) continue;
      const listed = cellItems(row.pieces);
      const pieces = listed.flatMap((piece) => {
        const key = piece.ref ? byOutput.get(piece.ref) : undefined;
        return key ? [key] : [];
      });
      if (pieces.length === 0) continue;
      sets.push({
        key: normalizeQuery(row.set.eng ?? "").replace(/[^a-z0-9]+/g, "-") || String(sets.length),
        name: localize(row.set, locale),
        size: typeof row.count === "number" ? row.count : listed.length,
        pieces: [...new Set(pieces)],
      });
    }
  }

  return { craftables, materials: [...materials.values()], sets };
}

export type CraftCatalog = ReadonlyMap<string, Craftable>;
export type MaterialCatalog = ReadonlyMap<string, CraftMaterial>;

export function craftCatalogOf(craftables: readonly Craftable[]): CraftCatalog {
  return new Map(craftables.map((craftable) => [craftable.key, craftable]));
}

export function materialCatalogOf(materials: readonly CraftMaterial[]): MaterialCatalog {
  return new Map(materials.map((material) => [material.key, material]));
}

function craftQty(value: number): number {
  return clampQty(value, MAX_CRAFT_QTY);
}

export function addCraft(lines: readonly CraftLine[], key: string, qty = 1): CraftLine[] {
  const held = lines.find((line) => line.key === key);
  if (held) return setCraftQty(lines, key, held.qty + qty);
  if (lines.length >= MAX_CRAFT_LINES) return [...lines];
  return [...lines, { key, qty: craftQty(qty) }];
}

export function setCraftQty(lines: readonly CraftLine[], key: string, qty: number): CraftLine[] {
  return lines.map((line) => (line.key === key ? { ...line, qty: craftQty(qty) } : line));
}

export function removeCraft(lines: readonly CraftLine[], key: string): CraftLine[] {
  return lines.filter((line) => line.key !== key);
}

export function addCraftSet(lines: readonly CraftLine[], set: CraftSet): CraftLine[] {
  return set.pieces.reduce<CraftLine[]>((all, key) => addCraft(all, key), [...lines]);
}

export function encodeCrafts(lines: readonly CraftLine[]): string {
  return lines.map((line) => (line.qty > 1 ? `${line.key}.${line.qty}` : line.key)).join("_");
}

export function decodeCrafts(text: string | null | undefined, catalog: CraftCatalog): CraftLine[] {
  const lines: CraftLine[] = [];
  for (const entry of (text ?? "").split("_")) {
    const found = /^([A-Za-z0-9-]+)(?:\.(\d{1,4}))?$/.exec(entry);
    if (!found || !catalog.has(found[1]) || lines.length >= MAX_CRAFT_LINES) continue;
    if (lines.some((line) => line.key === found[1])) continue;
    lines.push({ key: found[1], qty: craftQty(Number(found[2] ?? 1)) });
  }
  return lines;
}

export interface MaterialNeed {
  material: CraftMaterial;
  qty: number;
  cost?: number;
}

export interface CraftSummary {
  needs: MaterialNeed[];
  crafted: number;
  shopTotal: number;
  soldInShops: number;
  notSold: number;
}

export function summarizeCrafts(
  lines: readonly CraftLine[],
  catalog: ReadonlyMap<string, Pick<Craftable, "makes" | "parts">>,
  materials: MaterialCatalog,
): CraftSummary {
  const totals = new Map<string, number>();
  let crafted = 0;
  for (const line of lines) {
    const craftable = catalog.get(line.key);
    if (!craftable) continue;
    crafted += line.qty;
    const batches = Math.ceil(line.qty / craftable.makes);
    for (const part of craftable.parts) {
      totals.set(part.key, (totals.get(part.key) ?? 0) + part.qty * batches);
    }
  }
  const needs: MaterialNeed[] = [];
  for (const [key, qty] of totals) {
    const material = materials.get(key);
    if (!material) continue;
    needs.push({
      material,
      qty,
      ...(material.shop ? { cost: Math.ceil(material.shop.price * qty) } : {}),
    });
  }
  needs.sort((a, b) => b.qty - a.qty || a.material.name.localeCompare(b.material.name));
  const priced = needs.filter((need) => need.cost !== undefined);
  return {
    needs,
    crafted,
    shopTotal: priced.reduce((sum, need) => sum + need.cost!, 0),
    soldInShops: priced.length,
    notSold: needs.length - priced.length,
  };
}
