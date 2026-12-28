import type { ShownCell, ShownColumn } from "@/lib/data-view";
import { plainText } from "@/lib/markdown";
import type { EntityKind } from "@/types/game-data";

export interface GuideTable {
  table: string;
  id: string;
  sections?: readonly string[];
  collapsed?: readonly string[];
  sectionIds?: "bare";
  linkNames?: readonly EntityKind[];
}

export const GUIDE_TABLES: Readonly<Record<string, readonly GuideTable[]>> = {
  "home-rating": [
    {
      table: "home-rating",
      id: "home-rating-data",
      sections: ["criteria", "star-levels"],
      collapsed: ["criteria", "star-levels"],
    },
  ],
  "house-upgrades": [
    {
      table: "upgrades",
      id: "upgrades-data",
      sections: ["my-house", "starboat", "vibe-beacon"],
      collapsed: ["my-house"],
    },
  ],
  "season-of-snowfall": [
    {
      table: "season-of-snowfall",
      id: "season-of-snowfall-data",
      sectionIds: "bare",
      linkNames: ["currency", "item"],
      collapsed: ["wonder-keepsakes", "omnidex", "travel-pass"],
    },
  ],
  "weather-and-snow": [
    { table: "weather", id: "weather-data", collapsed: ["types", "winter-calendar"] },
  ],
};

const TABLE_LINE = /^\s*\|/;
const RULE_LINE = /^\s*\|[\s:|-]+\|\s*$/;

function textTables(markdown: string): string[][][] {
  const tables: string[][][] = [];
  let open = false;
  for (const line of markdown.split("\n")) {
    if (!TABLE_LINE.test(line)) {
      open = false;
      continue;
    }
    if (RULE_LINE.test(line)) continue;
    const cells = line.trim().replace(/^\||\|$/g, "").split("|").map((cell) => plainText(cell).toLowerCase());
    if (open) tables.at(-1)?.push(cells);
    else tables.push([cells]);
    open = true;
  }
  return tables;
}

export function writtenInText(
  section: { columns: readonly ShownColumn[]; rows: readonly (readonly ShownCell[])[] },
  markdown: string,
): boolean {
  const filled = section.columns.flatMap((_, at) => (section.rows.some((row) => row[at] !== null) ? [at] : []));
  const lead = filled.find((at) => section.columns[at].type === "text");
  if (lead === undefined || section.rows.length === 0) return false;
  const labels = section.rows.map((row) => row[lead]);
  return textTables(markdown).some(
    (table) =>
      table[0].length >= filled.length &&
      labels.every((label) => typeof label === "string" && table.some((cells) => cells.some((cell) => cell.includes(label.toLowerCase())))),
  );
}
