import type { Clothing } from "@/types/game-data";
import { base, known, unknown } from "./_helpers";

export const clothing: Clothing[] = [
  {
    ...base("clothing", "clover-tee", {
      name: "Clover Tee",
      jpn: "クローバーT",
      description: "A soft green tee with a four-leaf clover stitched on the pocket.",
    }),
    category: "top",
    sellPrice: known(120),
  },
  {
    ...base("clothing", "moonbeam-cap", {
      name: "Moonbeam Cap",
      description: "A navy cap dotted with tiny embroidered stars.",
    }),
    category: "hat",
    sellPrice: unknown(),
  },
];
