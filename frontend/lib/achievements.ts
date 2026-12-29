import type { Locale } from "@/i18n/locales";
import type { DataCell, DataSection } from "@/lib/data-tables";
import { localize } from "@/lib/localize";
import { tableHref } from "@/lib/table-href";
import { slugify } from "@/lib/vignettes";
import type { Localized } from "@/types/game-data";

export const ACHIEVEMENTS_TABLE = "achievements";
export const TITLES_TABLE = "titles";

export interface AchievementTier {
  tier: number;
  count: number;
  points: number;
}

export interface Achievement {
  key: string;
  english: string;
  name: string;
  goal: string;
  goalEnglish: string;
  tiers: AchievementTier[];
  points: number;
}

function isLocalized(cell: DataCell | undefined): cell is Localized {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell);
}

export function groupAchievements(section: Pick<DataSection, "rows">, locale: Locale): Achievement[] {
  const found = new Map<string, Achievement>();
  for (const row of section.rows) {
    if (!isLocalized(row.name) || !isLocalized(row.goal)) continue;
    const english = localize(row.name, "eng");
    const goalEnglish = localize(row.goal, "eng");
    const key = `${english}|${goalEnglish}`;
    const entry = found.get(key) ?? {
      key,
      english,
      name: localize(row.name, locale),
      goal: localize(row.goal, locale),
      goalEnglish,
      tiers: [],
      points: 0,
    };
    const points = typeof row.points === "number" ? row.points : 0;
    entry.tiers.push({
      tier: typeof row.tier === "number" ? row.tier : entry.tiers.length + 1,
      count: typeof row.count === "number" ? row.count : 0,
      points,
    });
    entry.points += points;
    found.set(key, entry);
  }
  return [...found.values()].map((entry) => ({
    ...entry,
    tiers: [...entry.tiers].sort((a, b) => a.tier - b.tier),
  }));
}

export function achievementAnchor(english: string): string {
  return slugify(english);
}

const NAMED_GOALS: readonly RegExp[] = [
  /^Catch an? (.+?)(?: on your planet| at the beach)?$/,
  /^Put on an? (.+)$/,
];

const PAGE_GOALS: readonly { match: RegExp; href: string }[] = [
  { match: /Glenn/, href: "/shops/glenns-goods" },
  { match: /Luca Arbor/, href: "/tools/luca-arbor-planner" },
  { match: /Luca Fruit/, href: tableHref("luca-fruits") },
  { match: /Daily Footprints/, href: "/dailies" },
  { match: /Home Rating/, href: "/guides/home-rating" },
  { match: /Dreamcrown/, href: "/guides/how-to-grow-dreamcrown-crops" },
  { match: /Dye furniture/, href: "/furniture#dyeing" },
  { match: /Dye Hair/, href: tableHref("hair-dye") },
  { match: /MiniCorner/, href: "/minicorner" },
  { match: /meteor shower/i, href: "/guides/how-to-unlock-terraforming" },
  { match: /Star Anchor/, href: "/guides/star-anchors" },
  { match: /Best Friends/, href: "/guides/best-friends" },
  { match: /Trading Rack/, href: "/market?view=trading" },
  { match: /Neighbor|Bond Level/i, href: "/neighbors" },
  { match: /house|Perfect Villa/i, href: "/guides/house-upgrades" },
  { match: /Omni-Gallery|Omnidex/, href: "/gallery" },
  { match: /Islets?|Starsea/, href: "/islets" },
  { match: /recipes|dish/i, href: "/recipes" },
  { match: /crops?\b|seeds|plants?\b|wildgrass|Sap/i, href: "/guides/farming" },
  { match: /Catch|Donate|shore-dwellers|Drifting Stars|Shooting Stars/i, href: "/gallery" },
  { match: /clothing|Fashion/i, href: "/clothing" },
  { match: /furniture|wallpaper|flooring|fences|souvenirs/i, href: "/furniture" },
];

export function goalEntityName(goalEnglish: string): string | null {
  for (const rule of NAMED_GOALS) {
    const found = rule.exec(goalEnglish);
    if (found) return found[1];
  }
  return null;
}

export function achievementPage(goalEnglish: string): string | null {
  return PAGE_GOALS.find((rule) => rule.match.test(goalEnglish))?.href ?? null;
}
