import {
  NAV_SECTIONS,
  ROUTE_SEGMENTS,
  SEGMENT_KINDS,
  sectionTitleKey,
  type NavKey,
  type RouteSegment,
} from "@/lib/entity-links";
import type { ToolHref } from "@/lib/tool-links";
import type { LeafTone } from "@/app/components/ui/section";
import type { MarkName } from "@/app/components/icons/ArtMark";
import type { EntityKind } from "@/types/game-data";

export type SectionHref = `/${RouteSegment}` | `/${RouteSegment}/${string}` | "/event-center";

export interface GameSystem {
  slug: string;
  tone: LeafTone;
  art: MarkName;
  tables: readonly string[];
  guides: readonly string[];
  tools: readonly ToolHref[];
  sections: readonly SectionHref[];
}

export const SYSTEMS = [
  {
    slug: "catching",
    art: "fish",
    tone: "gallery",
    tables: ["catching", "creature-sizes", "creature-trivia"],
    guides: [],
    tools: ["/tools/catch-now"],
    sections: ["/omnidex"],
  },
  {
    slug: "omni-gallery",
    art: "museum",
    tone: "gallery",
    tables: ["omni-gallery", "omnidex"],
    guides: [],
    tools: [],
    sections: ["/omnidex"],
  },
  {
    slug: "farming",
    art: "sprout",
    tone: "gallery",
    tables: ["farming", "crop-grades", "growth-stages", "drops"],
    guides: ["farming"],
    tools: ["/tools/profit-calculator"],
    sections: ["/omnidex", "/items"],
  },
  {
    slug: "flowers",
    art: "flower",
    tone: "gallery",
    tables: ["flower-breeding"],
    guides: [],
    tools: ["/tools/flower-breeding"],
    sections: [],
  },
  {
    slug: "cooking",
    art: "pot",
    tone: "recipes",
    tables: ["cooking"],
    guides: ["cooking"],
    tools: ["/tools/recipe-finder"],
    sections: ["/recipes"],
  },
  {
    slug: "crafting",
    art: "hammer",
    tone: "recipes",
    tables: [],
    guides: [],
    tools: ["/tools/crafting-calculator", "/tools/item-finder"],
    sections: ["/recipes", "/furniture"],
  },
  {
    slug: "neighbors",
    art: "neighbors",
    tone: "neighbors",
    tables: [
      "neighbor-planner",
      "friendship",
      "bond-levels",
      "neighbor-routines",
      "neighbor-requests",
      "neighbor-homes",
      "neighbor-stories",
      "neighbor-keepsakes",
      "neighbor-services",
      "letters",
    ],
    guides: ["inviting-neighbors", "making-friends-in-the-starsea"],
    tools: ["/tools/gifts", "/tools/neighbor-planner"],
    sections: ["/neighbors"],
  },
  {
    slug: "home",
    art: "cottage",
    tone: "furniture",
    tables: ["upgrades", "home-rating", "vignettes", "furniture-dyeing"],
    guides: ["house-upgrades", "home-rating", "vignettes", "how-to-unlock-terraforming"],
    tools: ["/tools/house-planner", "/minicorner"],
    sections: ["/furniture", "/furniture-sets"],
  },
  {
    slug: "appearance",
    art: "mannequin",
    tone: "clothing",
    tables: ["outfit-sets", "hair-dye"],
    guides: [],
    tools: ["/tools/my-look"],
    sections: ["/clothing", "/outfit-sets"],
  },
  {
    slug: "starsea-voyage",
    art: "boat",
    tone: "starsea",
    tables: ["islets", "galaxy-comparison", "voyage-companions", "neighbor-planner"],
    guides: [],
    tools: ["/tools/starsea-voyage", "/tools/neighbor-planner"],
    sections: ["/starsea", "/islets"],
  },
  {
    slug: "starsea-call",
    art: "wish",
    tone: "starsea-call",
    tables: ["starsea-call-pools"],
    guides: ["starsea-call"],
    tools: ["/tools/starsea-call-tracker"],
    sections: ["/starsea-call"],
  },
  {
    slug: "luca-arbor",
    art: "tree",
    tone: "starsea",
    tables: ["luca-arbor", "luca-fruits"],
    guides: ["luca-arbor-levels"],
    tools: ["/tools/luca-arbor-planner"],
    sections: [],
  },
  {
    slug: "weather-and-seasons",
    art: "weather",
    tone: "starsea",
    tables: ["weather", "season-of-snowfall"],
    guides: ["current-event-walkthrough"],
    tools: [],
    sections: ["/event-center"],
  },
  {
    slug: "money",
    art: "coins",
    tone: "shops",
    tables: ["shops", "currencies", "item-sources"],
    guides: [
      "how-to-earn-dough",
      "every-currency",
      "glenns-goods",
      "currencies-for-hoyoverse-players",
    ],
    tools: [],
    sections: ["/shops", "/currencies"],
  },
  {
    slug: "archiboos",
    art: "gift",
    tone: "currencies",
    tables: ["neighbor-keepsakes"],
    guides: [],
    tools: [],
    sections: ["/currencies/white-archiboo", "/currencies/snowspring-archiboo"],
  },
  {
    slug: "galactic-bazaar",
    art: "music",
    tone: "shops",
    tables: ["rhythm-game", "traffic-quiz"],
    guides: ["beat-boogie"],
    tools: [],
    sections: ["/shops/galactic-bazaar-prize-kiosk"],
  },
  {
    slug: "progress",
    art: "medal",
    tone: "action",
    tables: [
      "quests",
      "daily-tasks",
      "achievements",
      "titles",
      "ranks-and-collectibles",
      "reactions",
    ],
    guides: ["first-week-walkthrough", "life-guide"],
    tools: ["/dailies"],
    sections: [],
  },
] as const satisfies readonly GameSystem[];

export type SystemEntry = (typeof SYSTEMS)[number];
export type SystemSlug = SystemEntry["slug"];

export function findSystem(slug: string): SystemEntry | undefined {
  return SYSTEMS.find((system) => system.slug === slug);
}

export function systemsForTable(key: string): SystemEntry[] {
  return SYSTEMS.filter((system) => (system.tables as readonly string[]).includes(key));
}

export function systemPaths(): string[] {
  return ["/systems", ...SYSTEMS.map((system) => `/systems/${system.slug}`)];
}

export function inListedOrder<T>(
  listed: readonly string[],
  loaded: readonly T[],
  idOf: (item: T) => string,
): T[] {
  const byId = new Map(loaded.map((item) => [idOf(item), item]));
  return listed.flatMap((id) => byId.get(id) ?? []);
}

export async function loadedOrNone<T>(load: () => Promise<T[]>): Promise<T[]> {
  try {
    return await load();
  } catch {
    return [];
  }
}

export interface SectionLink {
  href: SectionHref;
  icon: NavKey | undefined;
  titleKey: ReturnType<typeof sectionTitleKey> | "nav.calendar";
  entity?: { kind: EntityKind; slug: string };
}

function isRouteSegment(segment: string): segment is RouteSegment {
  return (ROUTE_SEGMENTS as readonly string[]).includes(segment);
}

export function sectionLink(href: SectionHref): SectionLink {
  const [segment, slug] = href.slice(1).split("/");
  if (!isRouteSegment(segment)) return { href, icon: "calendar", titleKey: "nav.calendar" };
  return {
    href,
    icon: NAV_SECTIONS.find((item) => item.key === segment)?.key,
    titleKey: sectionTitleKey(segment),
    ...(slug ? { entity: { kind: SEGMENT_KINDS[segment][0], slug } } : {}),
  };
}
