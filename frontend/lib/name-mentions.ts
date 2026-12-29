import {
  getDataMentions,
  getDataTable,
  type DataCell,
  type DataMention,
  type DataSection,
  type DataTable,
} from "@/lib/data-tables";
import { isDish as hasDishId } from "@/lib/entity-links";
import { sellsForNeighbors, SHOP_TABLE } from "@/lib/shop-listing";
import type { Entity } from "@/types/game-data";

type Row = Record<string, DataCell>;
export type NamedTables = Readonly<Record<string, DataTable | null | undefined>>;

interface NameJoin {
  table: string;
  section?: string;
  kinds: readonly Entity["kind"][];
  text?: readonly string[];
  lists?: readonly string[];
  unlinked?: readonly string[];
  inText?: readonly string[];
  dishOnly?: boolean;
}

const GROWABLE: readonly Entity["kind"][] = ["crop", "forage"];
const PAID: readonly Entity["kind"][] = ["currency", "item"];
const SEASON_TABLE = "season-of-snowfall";

const JOINS: readonly NameJoin[] = [
  { table: "shops", kinds: ["item"], unlinked: ["item"] },
  { table: "creature-sizes", section: "fish", kinds: ["critter"], unlinked: ["creature"] },
  { table: "creature-sizes", section: "insect", kinds: ["critter"], unlinked: ["creature"] },
  { table: "creature-sizes", section: "critter", kinds: ["critter"], unlinked: ["creature"] },
  { table: "drops", section: "stone-deposits", kinds: ["forage", "item"], text: ["deposit"], unlinked: ["item"] },
  { table: "drops", section: "ground-objects", kinds: ["forage", "item"], text: ["object"] },
  { table: "crop-grades", section: "crops", kinds: [...GROWABLE, "item"], text: ["crop"], unlinked: ["seed"] },
  { table: "farming", section: "radiant-colors", kinds: GROWABLE, text: ["crop"] },
  { table: "farming", section: "odds-one-stage", kinds: GROWABLE, lists: ["crops"] },
  { table: "farming", section: "odds-two-stage", kinds: GROWABLE, lists: ["crops"] },
  { table: "farming", section: "yield", kinds: GROWABLE, lists: ["crops"] },
  { table: "farming", section: "pests", kinds: GROWABLE, lists: ["crops"] },
  { table: "quests", section: "neighbor-memos", kinds: ["recipe"], inText: ["memo", "description"], dishOnly: true },
  { table: "quests", section: "planet-memos", kinds: ["recipe"], inText: ["memo", "description"], dishOnly: true },
  { table: SEASON_TABLE, section: "neighbor-keepsakes", kinds: PAID, unlinked: ["reward"] },
  { table: SEASON_TABLE, section: "wonder-keepsakes", kinds: PAID, unlinked: ["reward"] },
  { table: SEASON_TABLE, section: "omnidex", kinds: PAID, unlinked: ["reward"] },
];

const HAIR_DYE_TABLE = "hair-dye";
const DYE_FLOWERS = "flowers";
const DYE_PAIRS = "combinations";
const LIST_SEPARATOR = /\s*,\s*/;
const COUNT_SUFFIX = /\s*\(×\d+\)$/;

const plain = (text: string | undefined): string => (text ?? "").trim().toLowerCase();

function english(cell: DataCell | undefined): string {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell) ? plain(cell.eng) : "";
}

function unlinkedNames(cell: DataCell | undefined): string[] {
  return Array.isArray(cell) ? cell.filter((item) => !item.ref).map((item) => plain(item.name?.eng)) : [];
}

function listedNames(cell: DataCell | undefined): string[] {
  return english(cell).split(LIST_SEPARATOR).filter(Boolean);
}

function rowNames(join: NameJoin, row: Row): string[] {
  return [
    ...(join.text ?? []).map((key) => english(row[key]).replace(COUNT_SUFFIX, "")),
    ...(join.lists ?? []).flatMap((key) => listedNames(row[key])),
    ...(join.unlinked ?? []).flatMap((key) => unlinkedNames(row[key])),
  ];
}

function isDishEntity(entity: Entity): boolean {
  return (
    entity.kind === "recipe" &&
    entity.materials.length === 0 &&
    (hasDishId(entity) || (entity.extra ?? []).some((row) => row.label.eng === "Ingredients"))
  );
}

function namedInText(join: NameJoin, row: Row, name: string): boolean {
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "u");
  return (join.inText ?? []).some((key) => pattern.test(english(row[key])));
}

function mentionOf(key: string, table: DataTable, section: DataSection, rows: Row[]): DataMention {
  return {
    key,
    title: table.title,
    section: { id: section.id, title: section.title, columns: section.columns },
    rows,
  };
}

function sameRow(a: Row, b: Row): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function joined(entity: Entity, join: NameJoin, tables: NamedTables): { section: DataSection; rows: Row[] }[] {
  if (!join.kinds.includes(entity.kind)) return [];
  if (join.dishOnly && !isDishEntity(entity)) return [];
  const table = tables[join.table];
  const name = plain(entity.name.eng);
  if (!table || !name) return [];
  return table.sections
    .filter((section) => join.section === undefined || section.id === join.section)
    .flatMap((section) => {
      const rows = section.rows.filter((row) => rowNames(join, row).includes(name) || namedInText(join, row, name));
      return rows.length > 0 ? [{ section, rows }] : [];
    });
}

function dyePairs(entity: Entity, own: readonly DataMention[], tables: NamedTables): DataMention[] {
  if (entity.kind !== "forage") return [];
  const table = tables[HAIR_DYE_TABLE];
  const flower = own
    .find((mention) => mention.key === HAIR_DYE_TABLE && mention.section.id === DYE_FLOWERS)
    ?.rows.find((row) => Array.isArray(row.colour) && row.colour.some((item) => item.ref === entity.id));
  const color = english(flower?.countsAs);
  const section = table?.sections.find((candidate) => candidate.id === DYE_PAIRS);
  if (!table || !section || !color) return [];
  const rows = section.rows.filter((row) => english(row.flowerA) === color || english(row.flowerB) === color);
  return rows.length > 0 ? [mentionOf(HAIR_DYE_TABLE, table, section, rows)] : [];
}

function neighborVersionRow(entity: Entity, row: Row): Row[] {
  if (!Array.isArray(row.item) || row.item.length !== 1) return [];
  const [item] = row.item;
  const isNeighborVersion = Boolean(item.ref?.startsWith("forage.")) && plain(item.name.eng) === plain(entity.name.eng);
  return isNeighborVersion ? [{ ...row, item: [{ ...item, ref: entity.id }] }] : [];
}

function neighborPrices(entity: Entity, own: readonly DataMention[], tables: NamedTables): DataMention[] {
  if (entity.kind !== "clothing") return [];
  const table = tables[SHOP_TABLE];
  if (!table || own.some((mention) => mention.key === SHOP_TABLE && sellsForNeighbors(mention.section.id))) return [];
  return table.sections
    .filter((section) => sellsForNeighbors(section.id))
    .flatMap((section) => {
      const rows = section.rows.flatMap((row) => neighborVersionRow(entity, row));
      return rows.length > 0 ? [mentionOf(SHOP_TABLE, table, section, rows)] : [];
    });
}

export function nameMentions(entity: Entity, own: readonly DataMention[], tables: NamedTables): DataMention[] {
  const found: DataMention[] = [];
  for (const join of JOINS) {
    const table = tables[join.table];
    if (!table) continue;
    for (const hit of joined(entity, join, tables)) {
      const held = own.find((mention) => mention.key === join.table && mention.section.id === hit.section.id);
      if (held) {
        const extra = hit.rows.filter((row) => !held.rows.some((have) => sameRow(have, row)));
        if (extra.length > 0) found.push({ ...held, rows: [...held.rows, ...extra] });
        continue;
      }
      found.push(mentionOf(join.table, table, hit.section, hit.rows));
    }
  }
  return [...found, ...dyePairs(entity, own, tables), ...neighborPrices(entity, own, tables)];
}

export function withNamedRows(own: readonly DataMention[], named: readonly DataMention[]): DataMention[] {
  const replaced = new Set(named.map((mention) => `${mention.key}/${mention.section.id}`));
  const kept = own.filter((mention) => !replaced.has(`${mention.key}/${mention.section.id}`));
  return [...kept, ...named];
}

const KIND_TABLES: Readonly<Partial<Record<Entity["kind"], readonly string[]>>> = {
  critter: ["creature-sizes"],
  forage: ["drops", "crop-grades", "farming", HAIR_DYE_TABLE],
  crop: ["crop-grades", "farming"],
  item: ["drops", "crop-grades", "shops", SEASON_TABLE],
  recipe: ["quests"],
  clothing: [SHOP_TABLE],
  currency: [SEASON_TABLE],
};

async function loadTable(key: string): Promise<DataTable | null> {
  try {
    return await getDataTable(key);
  } catch {
    return null;
  }
}

export async function getEntityMentions(entity: Entity): Promise<DataMention[]> {
  const own = await getDataMentions(entity.id);
  const keys = KIND_TABLES[entity.kind] ?? [];
  if (keys.length === 0) return own;
  const loaded = await Promise.all(keys.map(loadTable));
  const tables = Object.fromEntries(keys.map((key, at) => [key, loaded[at]]));
  return withNamedRows(own, nameMentions(entity, own, tables));
}
