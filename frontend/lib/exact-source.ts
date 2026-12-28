import type { DataCell, DataItem, DataMention } from "@/lib/data-tables";
import type { Localized } from "@/types/game-data";

const KEEPSAKE_TABLES: ReadonlySet<string> = new Set(["neighbor-keepsakes", "season-of-snowfall"]);
const KEEPSAKE_SECTIONS: ReadonlySet<string> = new Set(["keepsakes", "neighbor-keepsakes"]);
const SEASON_TABLE = "season-of-snowfall";
const SERVICES_TABLE = "neighbor-services";
const PASS_TRACK = "Travel Pass";
const FIXED_STAND = "Always on display";
const DAILY_STAND = "Rotates daily";

export interface KeepsakeSource {
  type: "keepsake";
  neighbor: string;
  stage: number;
  cost: number | null;
  repeat: number | null;
  currency: Localized;
  season: Localized | null;
  pass: boolean;
}

export interface GiftariumSource {
  type: "giftarium";
  price: number;
  currency: Localized;
  stand: "fixed" | "daily" | null;
}

export interface RackSource {
  type: "rack";
  sales: number;
}

export type ExactSource = KeepsakeSource | GiftariumSource | RackSource;

function items(cell: DataCell): DataItem[] {
  return Array.isArray(cell) ? cell : [];
}

function words(cell: DataCell): Localized {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell) ? cell : {};
}

function amount(cell: DataCell): number | null {
  return typeof cell === "number" && cell > 0 ? cell : null;
}

const holds = (cell: DataCell, id: string) => items(cell).some((item) => item.ref === id);

function keepsake(mention: DataMention, id: string): KeepsakeSource | null {
  if (!KEEPSAKE_TABLES.has(mention.key) || !KEEPSAKE_SECTIONS.has(mention.section.id)) return null;
  const row = mention.rows.find((each) => holds(each.reward, id) && typeof each.stage === "number");
  const neighbor = items(row?.neighbor).find((item) => item.ref)?.ref;
  if (!row || !neighbor) return null;
  return {
    type: "keepsake",
    neighbor,
    stage: row.stage as number,
    cost: amount(row.cost),
    repeat: amount(row.repeat),
    currency: mention.section.columns.find((column) => column.key === "cost")?.label ?? {},
    season: mention.key === SEASON_TABLE ? mention.title : null,
    pass: words(row.track).eng === PASS_TRACK,
  };
}

function giftarium(mention: DataMention, id: string): GiftariumSource | null {
  if (mention.key !== SERVICES_TABLE || mention.section.id !== "giftarium") return null;
  const row = mention.rows.find((each) => holds(each.item, id));
  const price = items(row?.price)[0];
  if (!row || !price?.qty) return null;
  const stand = words(row.stand).eng;
  return {
    type: "giftarium",
    price: price.qty,
    currency: price.name,
    stand: stand === FIXED_STAND ? "fixed" : stand === DAILY_STAND ? "daily" : null,
  };
}

function rack(mention: DataMention, id: string): RackSource | null {
  if (mention.key !== SERVICES_TABLE || mention.section.id !== "trading-racks") return null;
  const row = mention.rows.find((each) => holds(each.rack, id));
  return typeof row?.sales === "number" ? { type: "rack", sales: row.sales } : null;
}

export function exactSource(mentions: readonly DataMention[], id: string): ExactSource | null {
  for (const mention of mentions) {
    const found = keepsake(mention, id) ?? giftarium(mention, id) ?? rack(mention, id);
    if (found) return found;
  }
  return null;
}
