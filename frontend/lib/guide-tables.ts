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
