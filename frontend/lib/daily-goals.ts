import type { LoadedSection } from "@/lib/data-blocks";
import type { DataCell } from "@/lib/data-tables";
import { localize } from "@/lib/localize";
import type { Locale, Localized } from "@/types/game-data";

export const SHOW_OFF_ID = "show-off";
const GLENN = "/shops/glenns-goods";
const CATCH_NOW = "/tools/catch-now";

type GoalTarget = { href: string } | { named: string };

const GOAL_PAGES: readonly { match: RegExp; target: GoalTarget }[] = [
  { match: /\bshow off\b/i, target: { href: `#${SHOW_OFF_ID}` } },
  { match: /\brare insects\b|\bcatch insects\b|\bcatch fish\b|\bshore-dwellers\b/i, target: { href: CATCH_NOW } },
  { match: /\bdye hair\b/i, target: { href: "/tools/flower-breeding#hair-dye" } },
  { match: /\bgive gifts\b/i, target: { href: "/tools/gifts" } },
  { match: /\bstardash\b/i, target: { href: "#stardash" } },
  { match: /\bbuy seeds\b|\bbuy furniture\b|\bsell\b/i, target: { href: GLENN } },
  { match: /\bcook\b/i, target: { href: "/recipes" } },
  { match: /\bsmall tidepool aquarium\b/i, target: { named: "Small Tidepool Aquarium" } },
  { match: /\bmedium eco terrarium\b/i, target: { named: "Medium Eco Terrarium" } },
  { match: /\bmedium eco aquarium\b/i, target: { named: "Medium Eco Aquarium" } },
  { match: /\bcraft\b/i, target: { href: "/tools/crafting-calculator" } },
  { match: /\bhat-trick magic wheel\b/i, target: { named: "Civilla" } },
  { match: /\bobtain bazaar jellies\b/i, target: { href: "/currencies/bazaar-jelly#earn" } },
  { match: /\bstar anchors\b/i, target: { href: "/guides/star-anchors" } },
  { match: /\bislet\b/i, target: { href: "/islets" } },
  { match: /\bchop trees\b|\bgo mining\b/i, target: { href: "/guides/tree-sap-bamboo-wood" } },
];

export function goalPage(englishGoal: string, hrefOf: (englishName: string) => string | null): string | null {
  const target = GOAL_PAGES.find(({ match }) => match.test(englishGoal))?.target;
  if (!target) return null;
  return "href" in target ? target.href : hrefOf(target.named);
}

function words(cell: DataCell | undefined): Localized | null {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell) ? cell : null;
}

export function linkGoals(section: LoadedSection, key: string, hrefOf: (englishName: string) => string | null): LoadedSection {
  const at = section.columns.findIndex((column) => column.key === key);
  if (at < 0) return section;
  return {
    ...section,
    rows: section.rows.map((row, index) => {
      const cell = row[at];
      const href = typeof cell === "string" ? goalPage(words(section.source.rows[index]?.[key])?.eng ?? "", hrefOf) : null;
      return href && typeof cell === "string" ? row.map((each, column) => (column === at ? [{ name: cell, href }] : each)) : row;
    }),
  };
}

const REWARD = "reward";

export function sharedReward(section: Pick<LoadedSection, "source">, locale: Locale): { name: string; count: number } | null {
  const rewards = section.source.rows.map((row) => row[REWARD]);
  const first = rewards[0];
  if (rewards.length < 2 || !Array.isArray(first) || first.length !== 1) return null;
  const [{ name, qty }] = first;
  const same = rewards.every(
    (cell) => Array.isArray(cell) && cell.length === 1 && cell[0].name.eng === name.eng && cell[0].qty === qty,
  );
  return same ? { name: localize(name, locale), count: qty ?? 1 } : null;
}

export function withoutReward(section: LoadedSection): LoadedSection {
  const at = section.columns.findIndex((column) => column.key === REWARD);
  const keep = (_: unknown, column: number) => column !== at;
  return at < 0
    ? section
    : { ...section, columns: section.columns.filter(keep), rows: section.rows.map((row) => row.filter(keep)) };
}
