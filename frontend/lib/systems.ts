import {
  NAV_SECTIONS,
  ROUTE_SEGMENTS,
  SEGMENT_KINDS,
  sectionTitleKey,
  type NavKey,
  type RouteSegment,
} from "@/lib/entity-links";
import type { ToolHref } from "@/lib/tool-links";
import type { MarkName } from "@/app/components/icons/ArtMark";
import type { EntityKind } from "@/types/game-data";

export type SectionHref = `/${RouteSegment}` | `/${RouteSegment}/${string}` | "/calendar";

export interface GameSystem {
  slug: string;
  tone: RouteSegment | "action";
  art: MarkName;
  topics: readonly string[];
  guides: readonly string[];
  tools: readonly ToolHref[];
  sections: readonly SectionHref[];
}

export const SYSTEMS = [
  {
    slug: "neighbors",
    art: "neighbors",
    tone: "neighbors",
    topics: [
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
    topics: ["upgrades", "home-rating", "vignettes", "furniture-dyeing"],
    guides: ["house-upgrades", "home-rating", "vignettes", "how-to-unlock-terraforming"],
    tools: ["/tools/house-planner", "/minicorner", "/vignettes"],
    sections: ["/furniture", "/furniture-sets"],
  },
  {
    slug: "starsea-voyage",
    art: "boat",
    tone: "starsea",
    topics: ["islets", "galaxy-comparison", "voyage-companions", "neighbor-planner"],
    guides: [],
    tools: ["/tools/starsea-voyage", "/tools/neighbor-planner"],
    sections: ["/starsea", "/islets"],
  },
  {
    slug: "money",
    art: "coins",
    tone: "shops",
    topics: ["shops", "currencies", "item-sources"],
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
    slug: "progress",
    art: "medal",
    tone: "action",
    topics: [
      "quests",
      "daily-tasks",
      "achievements",
      "titles",
      "ranks-and-collectibles",
      "reactions",
    ],
    guides: ["first-week-walkthrough", "life-guide"],
    tools: ["/dailies", "/achievements"],
    sections: [],
  },
] as const satisfies readonly GameSystem[];

export type SystemEntry = (typeof SYSTEMS)[number];
export type SystemSlug = SystemEntry["slug"];

export function findSystem(slug: string): SystemEntry | undefined {
  return SYSTEMS.find((system) => system.slug === slug);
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
