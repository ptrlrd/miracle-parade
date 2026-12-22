import type { Locale } from "@/i18n/locales";
import { localize } from "@/lib/localize";
import type { DataCell, DataItem, DataSection, DataTable } from "@/lib/data-tables";
import type { Localized } from "@/types/game-data";

export const DAILY_TABLE = "daily-tasks";

const TASK_PAGES: readonly { match: RegExp; href: string }[] = [
  { match: /seed shopping|furniture shopping|sell creatures/i, href: "/shops/glenns-goods" },
  { match: /neighbor|gifts for|selfie/i, href: "/neighbors" },
  { match: /dish|culinary|delicacy/i, href: "/recipes" },
  { match: /bazaar|lingering/i, href: "/market" },
  { match: /decorating/i, href: "/furniture" },
  { match: /angler|bugcatcher|beachcomber|insect|shell/i, href: "/gallery" },
  { match: /islet|dry land|starsea fishing/i, href: "/islets" },
  { match: /^crafting$|crafter/i, href: "/tools/crafting-calculator" },
];

export function taskPage(taskName: string): string | null {
  return TASK_PAGES.find((page) => page.match.test(taskName))?.href ?? null;
}

export interface DailyExample {
  text: string;
  href: string | null;
}

export interface DailyGroup {
  count: number;
  examples: DailyExample[];
  reward: string | null;
}

export interface DailyFootprints {
  sets: DailyGroup;
  starter: DailyGroup;
  mingle: DailyGroup;
  perSet: number;
}

function textOf(cell: DataCell | undefined): Localized {
  if (typeof cell !== "object" || cell === null || Array.isArray(cell)) return {};
  return Object.fromEntries(Object.entries(cell).filter(([, value]) => typeof value === "string"));
}

function rewardOf(cell: DataCell | undefined, locale: Locale): string | null {
  const item: DataItem | undefined = Array.isArray(cell) ? cell[0] : undefined;
  if (!item) return null;
  const name = localize(item.name, locale);
  if (!name) return null;
  return `${item.qty ?? 1} ${name}`;
}

function distinctRows(section: DataSection | undefined, locale: Locale) {
  const seen = new Set<string>();
  const rows: { text: string; english: string; reward: string | null }[] = [];
  for (const row of section?.rows ?? []) {
    const goal = textOf(row.goal ?? row.task);
    const text = localize(goal, locale);
    const english = localize(textOf(row.task ?? row.goal), "eng");
    if (!text || seen.has(text)) continue;
    seen.add(text);
    rows.push({ text, english, reward: rewardOf(row.reward, locale) });
  }
  return rows;
}

export function pickExamples<T>(items: readonly T[], wanted: number): T[] {
  if (items.length <= wanted) return [...items];
  return Array.from({ length: wanted }, (_, at) => items[Math.floor((at * items.length) / wanted)]);
}

function group(section: DataSection | undefined, locale: Locale, counted: number): DailyGroup {
  const rows = distinctRows(section, locale);
  return {
    count: counted,
    examples: pickExamples(rows, 3).map((row) => ({ text: row.text, href: taskPage(row.english) })),
    reward: rows[0]?.reward ?? null,
  };
}

function setCount(section: DataSection | undefined): number {
  const sets = new Set<number>();
  for (const row of section?.rows ?? []) if (typeof row.set === "number") sets.add(row.set);
  return sets.size;
}

function tasksPerSet(section: DataSection | undefined): number {
  const per = new Map<number, number>();
  for (const row of section?.rows ?? []) {
    if (typeof row.set === "number" && !row.note) per.set(row.set, (per.get(row.set) ?? 0) + 1);
  }
  return Math.max(0, ...per.values());
}

export function readDailyFootprints(table: DataTable | null, locale: Locale): DailyFootprints | null {
  if (!table) return null;
  const find = (id: string) => table.sections.find((section) => section.id === id);
  const footprints = find("footprints");
  const starter = find("footprints-starter");
  const mingle = find("mingle");
  if (!footprints || !Array.isArray(footprints.rows) || footprints.rows.length === 0) return null;
  return {
    sets: group(footprints, locale, setCount(footprints)),
    starter: group(starter, locale, setCount(starter)),
    mingle: group(mingle, locale, mingle?.rows?.length ?? 0),
    perSet: tasksPerSet(footprints) || 4,
  };
}
