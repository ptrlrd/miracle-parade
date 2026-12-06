import type { Planetoid } from "@/types/game-data";
import { base, curated, en, known, unknown } from "./_helpers";

export const planetoids: Planetoid[] = [
  {
    ...base("planetoid", "clover-hollow", {
      name: "Clover Hollow",
      jpn: "クローバーのくぼ地",
      description:
        "A gentle green starter planetoid with rolling fields, a slow river and room for a first garden.",
    }),
    biome: "meadow",
    unlock: known(en("Available from the start.")),
  },
  {
    ...base("planetoid", "mossy-reach", {
      name: "Mossy Reach",
      description:
        "Tall trees and soft moss cover this shaded planetoid. Mushrooms glow along the paths after dark.",
    }),
    biome: "forest",
    unlock: known(en("Repair the star bridge in Clover Hollow.")),
  },
  {
    ...base("planetoid", "pearl-shoal", {
      name: "Pearl Shoal",
      jpn: "しんじゅの浅瀬",
      description:
        "A ring of pale beaches around a shallow lagoon. The tide leaves something new on the sand each morning.",
    }),
    biome: "shore",
    unlock: known(en("Reach friendship level 3 with any neighbor.")),
  },
  {
    ...base("planetoid", "amber-dunes", {
      name: "Amber Dunes",
      description:
        "Warm sand, wind-carved arches and a sky that stays golden for most of the day.",
      patch: "0.2",
    }),
    biome: "desert",
    unlock: curated(en("Collect 20 gallery entries, then talk to the ferry pilot.")),
  },
  {
    ...base("planetoid", "frostwhistle", {
      name: "Frostwhistle",
      description:
        "A small snowy planetoid where the wind hums through ice pillars. Best visited with a warm drink.",
      patch: "0.2",
    }),
    biome: "tundra",
    unlock: unknown(),
  },
  {
    ...base("planetoid", "glimmer-grotto", {
      name: "Glimmer Grotto",
      description:
        "A hollow planetoid full of crystal caves and underground pools lit from below.",
      patch: "0.3",
      notes: "Sample entry: unlock method is not confirmed yet.",
    }),
    biome: "cavern",
    unlock: unknown(),
  },
];
