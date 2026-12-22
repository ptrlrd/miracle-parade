import type { Locale } from "@/i18n/locales";
import type { DataCell, DataItem, DataTable } from "@/lib/data-tables";
import { localize } from "@/lib/localize";
import { ARBOR_SECTION, buildArborLevels, buildArborNodes } from "@/lib/luca-arbor";
import { tableHref } from "@/lib/table-href";
import type { Localized } from "@/types/game-data";

export const REWARD_SECTION = "level-rewards";

export interface ArborRow {
  level: number;
  english: string;
  name: string;
  milestone: string;
  cost: DataItem[];
  reward: DataItem[];
}

export type NodeTarget = { kind: "page"; href: string } | { kind: "forage" | "currency"; englishName: string };

function isLocalized(cell: DataCell | undefined): cell is Localized {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell);
}

function items(cell: DataCell | undefined): DataItem[] {
  return Array.isArray(cell) ? cell : [];
}

export function arborRows(table: DataTable | null | undefined, locale: Locale): ArborRow[] {
  const section = table?.sections.find((each) => each.id === ARBOR_SECTION);
  if (!section) return [];
  const valid = section.rows.filter(
    (row) => isLocalized(row.node) && localize(row.node, locale) !== "",
  );
  const nodes = buildArborNodes(table, locale);
  const levelOf = new Map<object, number>();
  for (const level of buildArborLevels(nodes)) {
    for (const option of level.options) levelOf.set(option, level.level);
  }
  const rewards = new Map<number, DataItem[]>();
  for (const row of table?.sections.find((each) => each.id === REWARD_SECTION)?.rows ?? []) {
    if (typeof row.level === "number") rewards.set(row.level, items(row.reward));
  }
  return valid.flatMap((row, at) => {
    const level = levelOf.get(nodes[at]);
    if (level === undefined) return [];
    return [
      {
        level,
        english: localize(row.node as Localized, "eng"),
        name: nodes[at].name,
        milestone: nodes[at].milestone ?? "",
        cost: items(row.cost),
        reward: rewards.get(level) ?? [],
      },
    ];
  });
}

export function arborNodeTarget(english: string): NodeTarget | null {
  const ecology = /^Ecology:\s*(.+)$/.exec(english);
  if (ecology) return { kind: "forage", englishName: ecology[1] };
  if (english === "Lucasprout") return { kind: "currency", englishName: english };
  if (/^Luca:|^Luca Fruit Slot$/.test(english)) return { kind: "page", href: tableHref("luca-fruits") };
  if (english === "Weather") return { kind: "page", href: "/guides/weather-and-snow" };
  if (english === "Neighbor Capacity") return { kind: "page", href: "/guides/inviting-neighbors" };
  if (english === "Farming Feature" || english === "Farm Plots") return { kind: "page", href: "/guides/farming" };
  if (english === "Meteor Shower") return { kind: "page", href: "/guides/how-to-unlock-terraforming" };
  if (/^Surprise: Title$/.test(english)) return { kind: "page", href: "/achievements#titles" };
  return null;
}
