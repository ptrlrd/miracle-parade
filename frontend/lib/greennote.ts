import type { Locale } from "@/i18n/locales";
import { type DataCell, type DataItem, type DataSection, type DataTable } from "@/lib/data-tables";
import { isRetiredTable, tableHref } from "@/lib/table-href";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { ENTITY_KINDS, type Entity, type EntityKind, type EntityRef } from "@/types/game-data";

export const FARMING_TABLE = "farming";

export const GREENNOTE_TABLES = [
  "farming",
  "crop-grades",
  "growth-stages",
  "flower-breeding",
  "greenmarket-crops",
  "luca-arbor",
  "luca-fruits",
] as const;

export type GreennoteTableKey = (typeof GREENNOTE_TABLES)[number];
export type GreennoteTables = Partial<Record<GreennoteTableKey, DataTable | null>>;

export type Say = (key: string, values?: Record<string, string | number>) => string;
export type Lookup = (id: string) => Entity | undefined;

export interface RewardItem {
  name: string;
  qty?: number;
  href?: string;
}

export interface FarmingLevel {
  level: number;
  goal: string;
  perk: string;
  rewards: RewardItem[];
  unlocked: RewardItem[];
}

export interface Fact {
  label: string;
  tag?: string;
  detail?: string;
}

export type SummaryId =
  | "grades"
  | "stages"
  | "fertilizers"
  | "pests"
  | "rare"
  | "flowers"
  | "selling"
  | "arbor";

export interface SectionPlan {
  id: SummaryId;
  table: GreennoteTableKey;
  anchor?: string;
  tools: readonly string[];
  guides: readonly string[];
  gallery?: boolean;
}

export const SECTION_PLANS: readonly SectionPlan[] = [
  { id: "grades", table: "farming", anchor: "grades", tools: [], guides: ["farming"] },
  { id: "stages", table: "growth-stages", tools: [], guides: [] },
  { id: "fertilizers", table: "farming", anchor: "fertilizers", tools: [], guides: ["farming"] },
  { id: "pests", table: "farming", anchor: "pests", tools: [], guides: [] },
  {
    id: "rare",
    table: "farming",
    anchor: "radiant-colors",
    tools: [],
    guides: ["how-to-grow-dreamcrown-crops"],
  },
  {
    id: "flowers",
    table: "flower-breeding",
    tools: ["/tools/flower-breeding"],
    guides: ["flower-breeding-cheat-sheet"],
  },
  {
    id: "selling",
    table: "greenmarket-crops",
    tools: ["/market"],
    guides: ["how-to-make-dough-fast"],
    gallery: true,
  },
  {
    id: "arbor",
    table: "luca-arbor",
    tools: ["/tools/luca-arbor-planner"],
    guides: ["luca-arbor-levels"],
  },
];

export const TOOL_STRIP = [
  "/tools/flower-breeding",
  "/tools/luca-arbor-planner",
  "/market",
  "/tools/crafting-calculator",
] as const;

export const FARMING_GUIDES = [
  "farming",
  "how-to-grow-dreamcrown-crops",
  "flower-breeding-cheat-sheet",
  "luca-arbor-levels",
  "how-to-make-dough-fast",
] as const;

export const CROP_GALLERY_HREF = "/gallery?type=crop";

const TOP_GRADES = 3;

function sectionOf(table: DataTable | null | undefined, id: string): DataSection | null {
  const found = table?.sections?.find((section) => section.id === id);
  return found && Array.isArray(found.rows) ? found : null;
}

function rowsOf(table: DataTable | null | undefined, id: string): Record<string, DataCell>[] {
  return sectionOf(table, id)?.rows ?? [];
}

function text(cell: DataCell, locale: Locale): string {
  if (cell === null || cell === undefined) return "";
  if (typeof cell === "string") return cell;
  if (typeof cell === "number" || Array.isArray(cell)) return "";
  return localize(cell, locale);
}

function num(cell: DataCell): number | null {
  return typeof cell === "number" && Number.isFinite(cell) ? cell : null;
}

function itemsOf(cell: DataCell): DataItem[] {
  return Array.isArray(cell) ? cell.filter((item) => item && item.name) : [];
}

export function entityRefs(ids: Iterable<string>): EntityRef[] {
  const kinds: readonly string[] = ENTITY_KINDS;
  const refs: EntityRef[] = [];
  for (const id of new Set(ids)) {
    const kind = id.split(".")[0];
    if (kinds.includes(kind)) refs.push({ kind: kind as EntityKind, id });
  }
  return refs;
}

export function itemRefOf(item: DataItem): string | undefined {
  if (item.ref) return item.ref;
  return typeof item.itemId === "number" && Number.isInteger(item.itemId) ? `item.${item.itemId}` : undefined;
}

function itemRefs(rows: Record<string, DataCell>[], keys: readonly string[]): string[] {
  const ids: string[] = [];
  for (const row of rows) {
    for (const key of keys) {
      for (const item of itemsOf(row[key])) {
        const ref = itemRefOf(item);
        if (ref) ids.push(ref);
      }
    }
  }
  return ids;
}

export function neededRefs(tables: GreennoteTables): EntityRef[] {
  const levels = itemRefs(rowsOf(tables.farming, "levels"), ["reward", "unlockedItems"]);
  const pair = itemRefs(rowsOf(tables["flower-breeding"], "pairs").slice(0, 1), [
    "parentA",
    "parentB",
    "result",
  ]);
  return entityRefs([...levels, ...pair]);
}

function shownItem(item: DataItem, locale: Locale, lookup: Lookup): RewardItem {
  const ref = itemRefOf(item);
  const entity = ref ? lookup(ref) : undefined;
  return {
    name: entity ? localize(entity.name, locale) : localize(item.name, locale),
    ...(typeof item.qty === "number" ? { qty: item.qty } : {}),
    ...(entity ? { href: entityHref(entity) } : {}),
  };
}

function itemName(cell: DataCell, locale: Locale, lookup: Lookup): string {
  return itemsOf(cell)
    .map((item) => shownItem(item, locale, lookup).name)
    .filter(Boolean)
    .join(", ");
}

export function farmingLevels(
  table: DataTable | null | undefined,
  locale: Locale,
  lookup: Lookup,
): FarmingLevel[] {
  return rowsOf(table, "levels")
    .flatMap((row) => {
      const level = num(row.level);
      if (level === null) return [];
      return [
        {
          level,
          goal: text(row.goal, locale),
          perk: text(row.perk, locale),
          rewards: itemsOf(row.reward).map((item) => shownItem(item, locale, lookup)),
          unlocked: itemsOf(row.unlockedItems).map((item) => shownItem(item, locale, lookup)),
        },
      ];
    })
    .sort((a, b) => a.level - b.level);
}

function gradeFacts(table: DataTable | null | undefined, locale: Locale, say: Say): Fact[] {
  const grades = rowsOf(table, "grades").flatMap((row, order) => {
    const grade = text(row.grade, locale);
    const how = text(row.how, locale);
    const level = num(row.level);
    return grade && how ? [{ grade, how, level, order }] : [];
  });
  return [...grades]
    .sort((a, b) => (b.level ?? 0) - (a.level ?? 0) || b.order - a.order)
    .slice(0, TOP_GRADES)
    .sort((a, b) => a.order - b.order)
    .map((entry) => ({
      label: entry.grade,
      detail: entry.how,
      ...(entry.level !== null ? { tag: say("skillLevel", { level: entry.level }) } : {}),
    }));
}

function stageFacts(
  grades: DataTable | null | undefined,
  growth: DataTable | null | undefined,
  locale: Locale,
  say: Say,
): Fact[] {
  const byStages = new Map<number, string[]>();
  for (const row of rowsOf(grades, "crops")) {
    const stages = num(row.stages);
    const crop = text(row.crop, locale);
    if (stages === null || !crop) continue;
    byStages.set(stages, [...(byStages.get(stages) ?? []), crop]);
  }
  const facts: Fact[] = [...byStages.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([stages, crops]) => ({ label: say("stageCount", { stages }), detail: crops.join(", ") }));
  const trees = rowsOf(growth, "trees").length;
  const shrubs = rowsOf(growth, "shrubs").length;
  const flowers = rowsOf(growth, "flowers").length;
  if (trees + shrubs + flowers > 0) {
    facts.push({ label: say("plantsLabel"), detail: say("plants", { trees, shrubs, flowers }) });
  }
  return facts;
}

function fertilizerFacts(table: DataTable | null | undefined, locale: Locale, say: Say): Fact[] {
  return rowsOf(table, "fertilizers").flatMap((row) => {
    const name = itemName(row.fertilizer, locale, () => undefined);
    if (!name) return [];
    const level = num(row.level);
    const effect = text(row.effect, locale);
    return [
      {
        label: name,
        ...(level !== null ? { tag: say("skillLevel", { level }) } : {}),
        ...(effect ? { detail: effect } : {}),
      },
    ];
  });
}

function pestFacts(table: DataTable | null | undefined, say: Say): Fact[] {
  const rows = rowsOf(table, "pests").flatMap((row) => {
    const points = num(row.points);
    const chance = num(row.chance);
    return points !== null && chance !== null ? [{ points, chance }] : [];
  });
  if (rows.length === 0) return [];
  const lowest = rows.reduce((a, b) => (b.chance < a.chance ? b : a));
  const highest = rows.reduce((a, b) => (b.chance > a.chance ? b : a));
  const facts: Fact[] = [{ label: say("pestLow"), detail: say("pestDetail", lowest) }];
  if (highest.chance !== lowest.chance) {
    facts.push({ label: say("pestHigh"), detail: say("pestDetail", highest) });
  }
  return facts;
}

function oddsFact(
  table: DataTable | null | undefined,
  id: string,
  labelKey: string,
  say: Say,
): Fact[] {
  const rows = rowsOf(table, id).flatMap((row) => {
    const points = num(row.points);
    const rare = num(row.rare);
    const top = num(row.top);
    return points !== null && rare !== null && top !== null ? [{ points, rare, top }] : [];
  });
  if (rows.length === 0) return [];
  const best = rows.reduce((a, b) => (b.points > a.points ? b : a));
  return [{ label: say(labelKey), detail: say("odds", best) }];
}

function rareFacts(table: DataTable | null | undefined, locale: Locale, say: Say): Fact[] {
  const colors = rowsOf(table, "radiant-colors");
  const crops = new Set(colors.map((row) => text(row.crop, locale)).filter(Boolean));
  return [
    ...oddsFact(table, "odds-one-stage", "oddsOne", say),
    ...oddsFact(table, "odds-two-stage", "oddsTwo", say),
    ...(colors.length > 0
      ? [{ label: say("radiantLabel"), detail: say("radiant", { variants: colors.length, crops: crops.size }) }]
      : []),
  ];
}

function flowerFacts(
  table: DataTable | null | undefined,
  locale: Locale,
  lookup: Lookup,
  say: Say,
): Fact[] {
  const pairs = rowsOf(table, "pairs");
  const colors = rowsOf(table, "colours");
  const facts: Fact[] = [];
  if (pairs.length > 0) facts.push({ label: say("pairsLabel"), detail: say("pairs", { count: pairs.length }) });
  if (colors.length > 0) facts.push({ label: say("colorsLabel"), detail: say("colors", { count: colors.length }) });
  const first = pairs[0];
  if (first) {
    const a = itemName(first.parentA, locale, lookup);
    const b = itemName(first.parentB, locale, lookup);
    const result = itemName(first.result, locale, lookup);
    if (a && b && result) facts.push({ label: say("exampleLabel"), detail: say("example", { a, b, result }) });
  }
  return facts;
}

function sellingFacts(table: DataTable | null | undefined, locale: Locale, say: Say): Fact[] {
  const crops = rowsOf(table, "crops").flatMap((row) => {
    const name = itemName(row.crop, locale, () => undefined);
    const base = num(row.base);
    const min = num(row.min);
    const max = num(row.max);
    return name && base !== null && min !== null && max !== null ? [{ name, base, min, max }] : [];
  });
  if (crops.length === 0) return [];
  const ranked = [...crops].sort((a, b) => b.base - a.base);
  return [
    { label: say("marketLabel"), detail: say("market", { count: crops.length }) },
    ...ranked.map((crop) => ({ label: crop.name, detail: say("price", crop) })),
  ];
}

function arborFacts(
  arbor: DataTable | null | undefined,
  fruits: DataTable | null | undefined,
  say: Say,
): Fact[] {
  const nodes = rowsOf(arbor, "nodes").length;
  const rewards = rowsOf(arbor, "level-rewards").length;
  const fruitCount = rowsOf(fruits, "fruits").length;
  return [
    ...(nodes > 0 ? [{ label: say("nodesLabel"), detail: say("nodes", { count: nodes }) }] : []),
    ...(rewards > 0 ? [{ label: say("rewardsLabel"), detail: say("rewards", { count: rewards }) }] : []),
    ...(fruitCount > 0 ? [{ label: say("fruitsLabel"), detail: say("fruits", { count: fruitCount }) }] : []),
  ];
}

export function summaryFacts(
  tables: GreennoteTables,
  locale: Locale,
  lookup: Lookup,
  say: Say,
): Record<SummaryId, Fact[]> {
  return {
    grades: gradeFacts(tables.farming, locale, say),
    stages: stageFacts(tables["crop-grades"], tables["growth-stages"], locale, say),
    fertilizers: fertilizerFacts(tables.farming, locale, say),
    pests: pestFacts(tables.farming, say),
    rare: rareFacts(tables.farming, locale, say),
    flowers: flowerFacts(tables["flower-breeding"], locale, lookup, say),
    selling: sellingFacts(tables["greenmarket-crops"], locale, say),
    arbor: arborFacts(tables["luca-arbor"], tables["luca-fruits"], say),
  };
}

export function sectionHref(plan: SectionPlan): string {
  const href = tableHref(plan.table);
  return plan.anchor && !isRetiredTable(plan.table) ? `${href}#${plan.anchor}` : href;
}
