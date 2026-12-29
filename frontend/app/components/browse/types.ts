import type { MarkGlyphName } from "@/app/components/ui";
import type { ArtSource } from "@/lib/placeholder-art";
import type { RouteSegment } from "@/lib/entity-links";
import type { EntityKind, HourRange, ScenePicture, Season, Weather } from "@/types/game-data";

export interface BrowseLink {
  label: string;
  href: string;
  art: ArtSource;
  qty?: number;
  kindLabel: string;
  description: string;
}

export interface BrowseNeedPart {
  label: string;
  href?: string;
  art?: ArtSource;
}

export interface BrowseNeed {
  qty: number;
  parts: BrowseNeedPart[];
}

export type BrowseValue =
  | { type: "text"; text: string; glyph?: MarkGlyphName; href?: string }
  | { type: "needs"; needs: BrowseNeed[] }
  | { type: "tags"; tags: string[] }
  | { type: "rarity"; value: number }
  | { type: "seasons"; seasons: Season[] }
  | { type: "weather"; weather: Weather[] }
  | { type: "links"; links: BrowseLink[] }
  | { type: "none" };

export type SortValue = number | string | null;

export interface BrowseCard {
  id: string;
  kind: EntityKind;
  slug: string;
  href: string;
  name: string;
  description: string;
  art: ArtSource;
  catalogNo: number;
  rarity?: number | null;
  tab?: string;
  scene?: ScenePicture;
  pieceIds?: string[];
  chests?: boolean;
  fields: Record<string, BrowseValue>;
}

export interface BrowseItem extends BrowseCard {
  search: string;
  variant?: boolean;
  hours?: HourRange[];
  facets: Record<string, string[]>;
  sort: Record<string, SortValue>;
}

export type BrowseCounts = Record<string, Record<string, number>>;

export interface BrowseOption {
  value: string;
  label: string;
  glyph?: MarkGlyphName;
  rarity?: number;
  aliases?: string[];
}

export interface BrowseFacet {
  key: string;
  label: string;
  options: BrowseOption[];
  bar?: boolean;
}

export interface BrowseBarCategory {
  value: string;
  label: string;
  tabs: string[];
}

export interface BrowseBarLink {
  label: string;
  href: string;
}

export interface BrowseBar {
  categoryFacet: string;
  tabFacet: string;
  categories: BrowseBarCategory[];
  links: BrowseBarLink[];
  legacy: Record<string, string[]>;
}

export interface BrowseSort {
  key: string;
  label: string;
  field: string;
  dir: "asc" | "desc";
}

export interface BrowseColumn {
  field: string;
  sortField?: string;
  align?: "left" | "right";
  stack?: boolean;
  wideOnly?: boolean;
  glyph?: MarkGlyphName;
  nowrap?: boolean;
}

export interface PlateLine {
  left: string[];
  right?: string;
  draw?: MarkGlyphName;
  wrap?: boolean;
}

export interface BrowseConfig {
  segment: RouteSegment;
  noun: string;
  searchPlaceholder: string;
  facets: BrowseFacet[];
  primary: string[];
  sorts: BrowseSort[];
  labels: Record<string, string>;
  layout: "plates" | "line" | "scenes";
  plate: PlateLine[];
  namedFields?: string[];
  preview: { tags: string[]; facts: string[] };
  columns: BrowseColumn[];
  stops?: string[];
  hourFilter?: boolean;
  bar?: BrowseBar;
  groups?: BrowseOption[];
  numbered?: boolean;
  chests?: boolean;
}

export interface BrowseData {
  config: BrowseConfig;
  items: BrowseItem[];
}

export interface BrowseListing {
  config: BrowseConfig;
  total: number;
  cards: BrowseCard[];
  counts: BrowseCounts;
  everything: BrowseItem[] | null;
}

export type BrowseViewMode = "grid" | "list";

export type FoundFilter = "all" | "yes" | "no" | "notThree" | "radiant" | "notRadiant";

export type FoundChoice = Exclude<FoundFilter, "all">;

export type HourFilter = number | "now" | null;

export interface BrowseState {
  q: string;
  facets: Record<string, string[]>;
  found: FoundFilter;
  hour: HourFilter;
  sort: string;
  view: BrowseViewMode;
  grouped: boolean;
}
