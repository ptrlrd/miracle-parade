import type { FurnitureSet, OutfitSet } from "@/types/game-data";
import { base, ref } from "./_helpers";

export const furnitureSets: FurnitureSet[] = [
  {
    ...base("furniture-set", "stargazer", {
      name: "Stargazer",
      jpn: "ほしみ",
      description: "Deep blue furniture for watching the night sky from bed.",
    }),
    pieces: [
      ref("furniture", "stargazer-telescope"),
      ref("furniture", "stargazer-bed"),
      ref("furniture", "stargazer-lamp"),
      ref("furniture", "stargazer-rug"),
    ],
  },
];

export const outfitSets: OutfitSet[] = [
  {
    ...base("outfit-set", "clover-stroll", {
      name: "Clover Stroll",
      description: "A tee and a cap for an evening walk through the clover.",
    }),
    pieces: [ref("clothing", "clover-tee"), ref("clothing", "moonbeam-cap")],
  },
];
