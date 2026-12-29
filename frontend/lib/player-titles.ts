import type { Locale } from "@/i18n/locales";
import type { DataCell, DataSection } from "@/lib/data-tables";
import { localize } from "@/lib/localize";
import type { Localized } from "@/types/game-data";

export type TitleGroupId =
  | "omnidex"
  | "neighbors"
  | "vignettes"
  | "minicorner"
  | "events"
  | "skills"
  | "loomix"
  | "more";

export interface TitleName {
  name: string;
  level?: number;
}

export interface TitleLine {
  key: string;
  unlock: string;
  titles: TitleName[];
}

export interface TitleGroup {
  id: TitleGroupId;
  count: number;
  lines: TitleLine[];
}

const DECORATING_LEVEL = /Vignette Decorating Skill Lv\. (\d+)/;

const FAMILIES: readonly { id: TitleGroupId; match: RegExp }[] = [
  { id: "omnidex", match: /^Obtained from Omnidex/ },
  { id: "neighbors", match: /Neighbor Bond Lv/ },
  { id: "vignettes", match: DECORATING_LEVEL },
  { id: "minicorner", match: /in MiniCorner/ },
  { id: "events", match: /Season of|\bevent\b|snowman/ },
  { id: "skills", match: /\bSkill L|Luca Arbor Lv|farming tasks/ },
  { id: "loomix", match: /awarded by Loomix/ },
  { id: "more", match: /(?:)/ },
];

function isLocalized(cell: DataCell | undefined): cell is Localized {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell);
}

export function groupTitles(section: DataSection, locale: Locale): TitleGroup[] {
  const groups = new Map<TitleGroupId, Map<string, TitleLine>>(FAMILIES.map(({ id }) => [id, new Map()]));
  for (const row of section.rows) {
    if (!isLocalized(row.name)) continue;
    const english = isLocalized(row.unlock) ? localize(row.unlock, "eng") : "";
    const { id } = FAMILIES.find(({ match }) => match.test(english))!;
    const level = DECORATING_LEVEL.exec(english)?.[1];
    const key = level ? id : english;
    const lines = groups.get(id)!;
    const line = lines.get(key) ?? {
      key,
      unlock: !level && isLocalized(row.unlock) ? localize(row.unlock, locale) : "",
      titles: [],
    };
    line.titles.push({ name: localize(row.name, locale), ...(level ? { level: Number(level) } : {}) });
    lines.set(key, line);
  }
  return [...groups].flatMap(([id, lines]) =>
    lines.size > 0
      ? [{ id, count: [...lines.values()].reduce((sum, line) => sum + line.titles.length, 0), lines: [...lines.values()] }]
      : [],
  );
}
