import type { Currency } from "@/types/game-data";
import { base } from "./_helpers";

export const currencies: Currency[] = [
  base("currency", "moon-coin", {
    name: "Moon Coin",
    jpn: "ムーンコイン",
    description: "The everyday coin of the planet, spent at the general store.",
  }),
  base("currency", "tide-token", {
    name: "Tide Token",
    description: "A token earned at the seaside fair and traded for prizes.",
  }),
];
