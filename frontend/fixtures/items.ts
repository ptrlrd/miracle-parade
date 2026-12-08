import type { Item } from "@/types/game-data";
import { base, known, ref, unknown } from "./_helpers";

export const items: Item[] = [
  {
    ...base("item", "copper-trowel", {
      name: "Copper Trowel",
      jpn: "どうのスコップ",
      description: "A small trowel for digging up roots without bruising them.",
    }),
    category: "tool",
    sellPrice: known(150),
    buyPrice: known(600),
    contents: [],
    related: [],
  },
  {
    ...base("item", "housewarming-gift-box", {
      name: "Housewarming Gift Box",
      description: "A ribboned box with two pieces for a new home.",
    }),
    category: "gift-box",
    sellPrice: unknown(),
    buyPrice: known(900),
    contents: [
      { item: ref("furniture", "cottage-table"), qty: 1 },
      { item: ref("furniture", "cottage-chair"), qty: 2 },
    ],
    related: [],
  },
  {
    ...base("item", "lantern-party-blueprint", {
      name: "Lantern Party Blueprint",
      description: "A rolled plan for an evening party lit by paper lanterns.",
    }),
    category: "blueprint",
    sellPrice: unknown(),
    buyPrice: unknown(),
    contents: [],
    related: [ref("item", "copper-trowel")],
  },
];
