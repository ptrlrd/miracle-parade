import type { Locale } from "@/i18n/locales";
import type { DataCell, DataColumn, DataItem, DataSection, DataTable } from "@/lib/data-tables";
import { entityHref } from "@/lib/entity-links";
import { splitTastes } from "@/lib/gift-tastes";
import { localize } from "@/lib/localize";
import { normalizeQuery, withinTypos } from "@/lib/search-index";
import { tableSectionHref } from "@/lib/table-href";
import type { Entity, EntityKind, ExtraDetail, Localized } from "@/types/game-data";

export const SOURCE_TYPES = ["shop", "craft", "cook", "pool", "reward", "chance", "breed", "note"] as const;
export const USE_TYPES = [
  "recipe",
  "dish",
  "teaches",
  "loved",
  "liked",
  "disliked",
  "request",
  "cost",
  "parent",
  "vignette",
] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];
export type UseType = (typeof USE_TYPES)[number];
export type FactType = SourceType | UseType;

export interface FinderPart {
  key: string;
  name: string;
  qty: number;
}

export interface FinderFact {
  type: FactType;
  label: string;
  href?: string;
  qty?: number;
  detail?: string;
  parts?: FinderPart[];
}

export interface FinderItem {
  key: string;
  name: string;
  kind?: EntityKind;
  href?: string;
  icon?: string;
  category?: string;
  sources: FinderFact[];
  uses: FinderFact[];
}

export interface FinderInput {
  entities: readonly Entity[];
  tables: Readonly<Record<string, DataTable | null | undefined>>;
  locale: Locale;
  formatNumber: (value: number) => string;
}

export const FINDER_TABLES = [
  "shops",
  "starsea-call-pools",
  "neighbor-services",
  "flower-breeding",
  "neighbor-keepsakes",
  "letters",
  "daily-tasks",
  "farming",
  "home-rating",
  "neighbor-homes",
  "neighbor-stories",
  "omnidex",
  "ranks-and-collectibles",
  "rhythm-game",
  "season-of-snowfall",
  "traffic-quiz",
  "vignettes",
  "bond-levels",
  "upgrades",
  "luca-arbor",
  "friendship",
  "reactions",
  "neighbor-requests",
  "drops",
] as const;

interface TableRule {
  table: (typeof FINDER_TABLES)[number];
  section?: RegExp;
  column: string;
  type: FactType;
}

const TABLE_RULES: TableRule[] = [
  { table: "shops", column: "item", type: "shop" },
  { table: "starsea-call-pools", section: /^exchange-/, column: "item", type: "shop" },
  { table: "starsea-call-pools", section: /^pool-/, column: "item", type: "pool" },
  { table: "neighbor-services", section: /^giftarium$/, column: "item", type: "shop" },
  { table: "neighbor-services", section: /^hat-box$/, column: "hats", type: "chance" },
  { table: "neighbor-services", section: /^hat-box$/, column: "cost", type: "cost" },
  { table: "neighbor-services", section: /^stone-/, column: "result", type: "chance" },
  { table: "neighbor-keepsakes", column: "reward", type: "reward" },
  { table: "letters", column: "gift", type: "reward" },
  { table: "daily-tasks", column: "reward", type: "reward" },
  { table: "farming", section: /^levels$/, column: "reward", type: "reward" },
  { table: "home-rating", column: "reward", type: "reward" },
  { table: "neighbor-homes", section: /^star-rewards$/, column: "reward", type: "reward" },
  { table: "neighbor-stories", column: "reward", type: "reward" },
  { table: "omnidex", column: "reward", type: "reward" },
  { table: "ranks-and-collectibles", column: "rewards", type: "reward" },
  { table: "rhythm-game", section: /^after-limit$/, column: "item", type: "reward" },
  { table: "season-of-snowfall", column: "reward", type: "reward" },
  { table: "traffic-quiz", column: "prize", type: "reward" },
  { table: "vignettes", column: "reward", type: "reward" },
  { table: "vignettes", column: "items", type: "vignette" },
  { table: "bond-levels", section: /^bff-gifts$/, column: "outfit", type: "reward" },
  { table: "bond-levels", section: /^bff-gifts$/, column: "recipe", type: "reward" },
  { table: "upgrades", column: "cost", type: "cost" },
  { table: "luca-arbor", column: "cost", type: "cost" },
  { table: "friendship", section: /^co-build$/, column: "cost", type: "cost" },
  { table: "reactions", column: "cost", type: "cost" },
  { table: "drops", column: "item", type: "chance" },
];

const ITEM_KINDS: EntityKind[] = [
  "crop",
  "forage",
  "critter",
  "furniture",
  "clothing",
  "recipe",
  "item",
];
const SOURCE_NOTES = new Set([
  "obtained from",
  "how to get",
  "picked from",
  "grown from",
  "grows on",
  "dropped when chopping",
  "distribution",
  "islets",
]);
const SHOP_NOTE = "how to get";
const INGREDIENTS = "ingredients";
const COOKED_IN = "cooked in";
const TASTE_LABELS = [
  ["liked", "also likes"],
  ["disliked", "also dislikes"],
] as const;
export const BOND_QUESTS_ANCHOR = "bond-quests";
const CONTEXT_PIECES = 3;
const CONTEXT_NAMES = 3;
const CONTEXT_LENGTH = 90;
const USES: ReadonlySet<string> = new Set(USE_TYPES);

type Row = Record<string, DataCell>;

function isLocalized(cell: DataCell): cell is Localized {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell);
}

function cellItems(row: Row, key: string): DataItem[] {
  const cell = row[key];
  return Array.isArray(cell) ? cell : [];
}

function english(text: Localized | undefined): string {
  return text?.eng ?? "";
}

function clip(text: string): string {
  return text.length > CONTEXT_LENGTH ? `${text.slice(0, CONTEXT_LENGTH - 1).trimEnd()}…` : text;
}

function extraValue(extra: readonly ExtraDetail[] | undefined, label: string): Localized | undefined {
  return (extra ?? []).find((row) => english(row.label).trim().toLowerCase() === label)?.value;
}

export function requestSubjects(request: string, details: string): string[] {
  const counted = request.replace(/^\s*(?:\d+|one|two|three|four|five)\s+/i, "").trim();
  const names = [details.trim(), counted, counted.replace(/s$/i, ""), counted.replace(/es$/i, "")];
  return [...new Set(names.filter(Boolean).map((name) => name.toLowerCase()))];
}

const NAMED_TEXT = /[\p{L}\p{N}]/u;

export function ingredientGroups(text: string): string[][] {
  const groups = text
    .split("+")
    .map((part) =>
      part
        .split("/")
        .map((name) => name.trim())
        .filter((name) => NAMED_TEXT.test(name)),
    )
    .filter((group) => group.length > 0);
  const joined = new Map(
    groups.filter((group) => group.length > 1).map((group) => [group.join(" "), group] as const),
  );
  return groups.flatMap((group) => {
    const parts = group.length === 1 ? joined.get(group[0]) : undefined;
    return parts ? parts.map((name) => [name]) : [group];
  });
}

export function buildFinderIndex({ entities, tables, locale, formatNumber }: FinderInput): FinderItem[] {
  const read = (text: Localized | undefined) => localize(text, locale);
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const items = new Map<string, FinderItem>();
  const shopNotes = new Map<FinderItem, FinderFact>();
  const named = new Map<string, string>();

  const listed = entities
    .filter((entity) => ITEM_KINDS.includes(entity.kind))
    .sort(
      (a, b) =>
        ITEM_KINDS.indexOf(a.kind) - ITEM_KINDS.indexOf(b.kind) || a.catalogNo - b.catalogNo,
    );
  for (const entity of listed) {
    items.set(entity.id, {
      key: entity.id,
      name: read(entity.name),
      kind: entity.kind,
      href: entityHref(entity),
      ...(entity.icon ? { icon: entity.icon } : {}),
      ...("category" in entity && entity.category ? { category: entity.category } : {}),
      sources: [],
      uses: [],
    });
    const plain = normalizeQuery(english(entity.name));
    if (plain && !named.has(plain)) named.set(plain, entity.id);
  }

  const thing = (name: Localized | undefined, ref?: string): FinderItem | null => {
    if (ref?.startsWith("neighbor.")) return null;
    const known = ref ? items.get(ref) : undefined;
    if (known) return known;
    const plain = normalizeQuery(english(name) || read(name));
    if (!plain) return null;
    const sameName = items.get(named.get(plain) ?? "");
    if (sameName) return sameName;
    const key = `name:${plain}`;
    let item = items.get(key);
    if (!item) {
      item = { key, name: read(name), sources: [], uses: [] };
      items.set(key, item);
    }
    return item;
  };

  const note = (item: FinderItem | null, fact: FinderFact) => {
    if (!item) return;
    const list = USES.has(fact.type) ? item.uses : item.sources;
    const same = list.some(
      (other) =>
        other.type === fact.type &&
        other.label === fact.label &&
        other.detail === fact.detail &&
        other.qty === fact.qty,
    );
    if (!same) list.push(fact);
  };

  const itemNames = (list: DataItem[]): string =>
    list
      .slice(0, CONTEXT_NAMES)
      .map((item) => {
        const entity = item.ref ? byId.get(item.ref) : undefined;
        const name = entity ? read(entity.name) : read(item.name);
        return item.qty !== undefined && item.qty !== 1 ? `${name} ×${formatNumber(item.qty)}` : name;
      })
      .join(", ");

  const context = (columns: DataColumn[], row: Row, skipped: string[]): string => {
    const pieces: string[] = [];
    for (const column of columns) {
      if (skipped.includes(column.key)) continue;
      const cell = row[column.key];
      if (typeof cell === "number") pieces.push(`${read(column.label)} ${formatNumber(cell)}`);
      else if (Array.isArray(cell)) pieces.push(itemNames(cell));
      else if (isLocalized(cell)) pieces.push(clip(read(cell)));
    }
    return pieces.filter(Boolean).slice(0, CONTEXT_PIECES).join(" · ");
  };

  const price = (row: Row): string => {
    const paid = cellItems(row, "price");
    if (paid.length > 0) return itemNames(paid);
    if (typeof row.price !== "number") return "";
    const currency = Array.isArray(row.currency)
      ? itemNames(row.currency)
      : isLocalized(row.currency)
        ? read(row.currency)
        : "";
    return [formatNumber(row.price), currency].filter(Boolean).join(" ");
  };

  for (const entity of entities) {
    if (entity.kind === "recipe") {
      const dish = items.get(entity.id) ?? null;
      const name = read(entity.name);
      const href = entityHref(entity);
      const made = entity.output ? byId.get(entity.output.id) : undefined;
      const parts: FinderPart[] = entity.materials.flatMap((material) => {
        const part = items.get(material.item.id);
        return part ? [{ key: part.key, name: part.name, qty: material.qty }] : [];
      });
      if (made) {
        note(items.get(made.id) ?? null, {
          type: "craft",
          label: name,
          href,
          ...(entity.outputQty > 1 ? { qty: entity.outputQty } : {}),
          ...(parts.length > 0 ? { parts } : {}),
        });
        note(dish, { type: "teaches", label: read(made.name), href: entityHref(made) });
      }
      for (const part of parts) {
        note(items.get(part.key) ?? null, {
          type: "recipe",
          label: made ? read(made.name) : name,
          href,
          qty: part.qty,
        });
      }
      const ingredients = extraValue(entity.extra, INGREDIENTS);
      if (ingredients) {
        const cookedIn = read(extraValue(entity.extra, COOKED_IN));
        note(dish, {
          type: "cook",
          label: read(ingredients),
          ...(cookedIn ? { detail: cookedIn } : {}),
        });
        const groups = ingredientGroups(english(ingredients));
        const shown = ingredientGroups(read(ingredients));
        const aligned =
          shown.length === groups.length &&
          shown.every((group, at) => group.length === groups[at].length);
        const counts = new Map<string, { name: Localized; qty: number }>();
        groups.forEach((group, at) =>
          group.forEach((plain, option) => {
            const key = normalizeQuery(plain);
            const seen = counts.get(key);
            if (seen) seen.qty += 1;
            else {
              counts.set(key, {
                name: aligned ? { eng: plain, [locale]: shown[at][option] } : { eng: plain },
                qty: 1,
              });
            }
          }),
        );
        for (const ingredient of counts.values()) {
          const eaten = thing(ingredient.name);
          if (eaten !== dish) note(eaten, { type: "dish", label: name, href, qty: ingredient.qty });
        }
      }
    }
    if (entity.kind === "neighbor") {
      const fan = { label: read(entity.name), href: entityHref(entity) };
      for (const ref of entity.lovedGifts) note(items.get(ref.id) ?? null, { type: "loved", ...fan });
      for (const ref of entity.likedGifts) note(items.get(ref.id) ?? null, { type: "liked", ...fan });
      for (const ref of entity.dislikedGifts ?? []) {
        note(items.get(ref.id) ?? null, { type: "disliked", ...fan });
      }
      for (const [type, tasteLabel] of TASTE_LABELS) {
        const tastes = extraValue(entity.extra, tasteLabel);
        const plain = splitTastes(english(tastes));
        const shown = splitTastes(read(tastes));
        plain.forEach((taste, at) => {
          const name = shown.length === plain.length ? { eng: taste, [locale]: shown[at] } : { eng: taste };
          note(thing(name), { type, ...fan });
        });
      }
    }
    const item = items.get(entity.id);
    if (!item) continue;
    for (const row of entity.extra ?? []) {
      const plain = english(row.label).trim().toLowerCase();
      const value = read(row.value);
      if (!SOURCE_NOTES.has(plain) || !value) continue;
      const fact: FinderFact = { type: "note", label: read(row.label), detail: value };
      note(item, fact);
      if (plain === SHOP_NOTE) shopNotes.set(item, fact);
    }
  }

  const sectionLabel = (table: DataTable, section: DataSection, type: FactType): string => {
    const [tableTitle, sectionTitle] = [read(table.title), read(section.title)];
    if (type === "shop" || type === "pool" || table.sections.length === 1) return sectionTitle;
    return sectionTitle.includes(tableTitle) ? sectionTitle : `${tableTitle}: ${sectionTitle}`;
  };

  for (const rule of TABLE_RULES) {
    const table = tables[rule.table];
    for (const section of table?.sections ?? []) {
      if (rule.section && !rule.section.test(section.id)) continue;
      const label = sectionLabel(table!, section, rule.type);
      const href = tableSectionHref(rule.table, section.id);
      for (const row of section.rows) {
        const detail =
          rule.type === "shop"
            ? [price(row), isLocalized(row.restocks) ? read(row.restocks) : ""].filter(Boolean).join(" · ")
            : context(section.columns, row, [rule.column]);
        for (const entry of cellItems(row, rule.column)) {
          note(thing(entry.name, entry.ref), {
            type: rule.type,
            label,
            href,
            ...(entry.qty !== undefined && entry.qty !== 1 ? { qty: entry.qty } : {}),
            ...(detail ? { detail } : {}),
          });
        }
      }
    }
  }

  const breeding = tables["flower-breeding"];
  const pairs = breeding?.sections.find((section) => section.id === "pairs");
  for (const row of pairs?.rows ?? []) {
    const [first] = cellItems(row, "parentA");
    const [second] = cellItems(row, "parentB");
    const [result] = cellItems(row, "result");
    if (!first || !second || !result) continue;
    const child = thing(result.name, result.ref);
    const href = "/tools/flower-breeding#flower-charts";
    const parents = [thing(first.name, first.ref), thing(second.name, second.ref)];
    note(child, {
      type: "breed",
      label: read(pairs!.title),
      href,
      detail: parents.map((parent) => parent?.name ?? "").join(" + "),
    });
    parents.forEach((parent, at) => {
      const other = parents[1 - at];
      if (!child || !parent) return;
      note(parent, {
        type: "parent",
        label: child.name,
        href: child.href ?? href,
        ...(other && other !== parent ? { detail: `+ ${other.name}` } : {}),
      });
    });
  }

  const neighborFact = (row: Row, anchor: string): { label: string; href: string } | null => {
    const [who] = cellItems(row, "neighbor");
    const neighbor = who?.ref ? byId.get(who.ref) : undefined;
    return neighbor
      ? { label: read(neighbor.name), href: `${entityHref(neighbor)}#${anchor}` }
      : null;
  };

  const homes = tables["neighbor-homes"]?.sections.find((section) => section.id === "furniture");
  for (const row of homes?.rows ?? []) {
    const asker = neighborFact(row, "data-neighbor-homes");
    if (!asker) continue;
    const detail = context(homes!.columns, row, ["neighbor", "furniture"]);
    for (const entry of cellItems(row, "furniture")) {
      note(thing(entry.name, entry.ref), {
        type: "request",
        ...asker,
        ...(entry.qty !== undefined ? { qty: entry.qty } : {}),
        ...(detail ? { detail } : {}),
      });
    }
  }

  for (const section of tables["neighbor-requests"]?.sections ?? []) {
    for (const row of section.rows) {
      const asker = neighborFact(row, BOND_QUESTS_ANCHOR);
      if (!asker) continue;
      const request = isLocalized(row.request) ? row.request : undefined;
      const details = isLocalized(row.details) ? row.details : undefined;
      const category = isLocalized(row.category) ? row.category : undefined;
      const match = requestSubjects(english(request), english(details))
        .map((name) => items.get(named.get(normalizeQuery(name)) ?? ""))
        .find(Boolean);
      const wanted = match ?? (category ? thing(category) : null);
      note(wanted, { type: "request", ...asker, detail: read(request) });
    }
  }

  for (const [item, repeated] of shopNotes) {
    if (item.sources.some((fact) => fact.type === "shop")) {
      item.sources = item.sources.filter((fact) => fact !== repeated);
    }
  }

  return [...items.values()];
}

export interface PreparedItem {
  item: FinderItem;
  name: string;
  words: string[];
}

const EXACT = 100;
const PREFIX = 80;
const WORD_PREFIX = 60;
const INSIDE = 40;
const TYPO = 20;

function words(text: string): string[] {
  return text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
}

function typoLimit(length: number): number {
  if (length < 4) return 0;
  return length < 8 ? 1 : 2;
}

export function prepareFinder(items: readonly FinderItem[]): PreparedItem[] {
  return items.map((item) => {
    const name = normalizeQuery(item.name);
    return { item, name, words: words(name) };
  });
}

function closeTo(asked: string, word: string): boolean {
  const limit = typoLimit(asked.length);
  if (limit === 0) return false;
  return (
    withinTypos(asked, word, limit) ||
    (word.length > asked.length && withinTypos(asked, word.slice(0, asked.length), limit))
  );
}

function matchPoints(entry: PreparedItem, q: string, asked: string[]): number {
  if (entry.name === q) return EXACT;
  if (entry.name.startsWith(q)) return PREFIX;
  if (asked.length > 0 && asked.every((part) => entry.words.some((word) => word.startsWith(part)))) {
    return WORD_PREFIX;
  }
  if (entry.name.includes(q)) return INSIDE;
  const near = asked.every((part) =>
    entry.words.some((word) => word.startsWith(part) || closeTo(part, word)),
  );
  return asked.length > 0 && near ? TYPO : 0;
}

function factCount(item: FinderItem): number {
  return item.sources.length + item.uses.length;
}

export function searchFinder(index: readonly PreparedItem[], query: string, limit: number): FinderItem[] {
  const q = normalizeQuery(query);
  if (!q) return [];
  const asked = words(q);
  const hits = index
    .map((entry) => ({ entry, points: matchPoints(entry, q, asked) }))
    .filter((hit) => hit.points > 0);
  const best = Math.max(0, ...hits.map((hit) => hit.points));
  return hits
    .filter((hit) => hit.points > TYPO || best === TYPO)
    .sort(
      (a, b) =>
        b.points - a.points ||
        Number(factCount(b.entry.item) > 0) - Number(factCount(a.entry.item) > 0) ||
        a.entry.name.length - b.entry.name.length ||
        a.entry.name.localeCompare(b.entry.name),
    )
    .slice(0, limit)
    .map((hit) => hit.entry.item);
}

export function mostUsedMaterials(items: readonly FinderItem[], count: number): FinderItem[] {
  const recipes = (item: FinderItem) => item.uses.filter((fact) => fact.type === "recipe").length;
  return items
    .filter((item) => recipes(item) > 0)
    .sort((a, b) => recipes(b) - recipes(a) || a.name.localeCompare(b.name))
    .slice(0, count);
}

export const SUGGESTED_ITEMS = 8;
const EXAMPLE_FACTS = 40;

export interface FinderStarter {
  suggestions: Pick<FinderItem, "key" | "name">[];
  example: FinderItem;
}

export function finderStarter(items: readonly FinderItem[]): FinderStarter | null {
  const materials = mostUsedMaterials(items, SUGGESTED_ITEMS);
  const known = materials.filter((item) => item.sources.length > 0);
  const example = known.find((item) => factCount(item) <= EXAMPLE_FACTS) ?? known.at(-1);
  if (!example) return null;
  return { suggestions: materials.map(({ key, name }) => ({ key, name })), example };
}

const FACT_ORDER: FactType[] = [...SOURCE_TYPES, ...USE_TYPES];

export function orderedFacts(facts: readonly FinderFact[]): FinderFact[] {
  return [...facts].sort((a, b) => FACT_ORDER.indexOf(a.type) - FACT_ORDER.indexOf(b.type));
}

const loaded = new Map<string, Promise<FinderItem[]>>();

export function loadFinderIndex(locale: string): Promise<FinderItem[]> {
  const known = loaded.get(locale);
  if (known) return known;
  const pending = fetch(`/item-finder-index/${locale}.json`).then((response) => {
    if (!response.ok) throw new Error(`item finder index ${response.status}`);
    return response.json() as Promise<FinderItem[]>;
  });
  pending.catch(() => loaded.delete(locale));
  loaded.set(locale, pending);
  return pending;
}
