import type { Forage } from "@/types/game-data";
import { base, known, ref, unknown } from "./_helpers";

export const forage: Forage[] = [
  {
    ...base("forage", "driftwood", {
      name: "Driftwood",
      jpn: "流木",
      description: "Smooth, sun-bleached wood washed up by the tide. A basic crafting material.",
    }),
    subCategory: "materials",
    locations: [ref("planetoid", "pearl-shoal"), ref("planetoid", "clover-hollow")],
    sellPrice: known(15),
  },
  {
    ...base("forage", "soft-clay", {
      name: "Soft Clay",
      description: "Cool grey clay dug from riverbanks. Easy to shape, sturdy once fired.",
    }),
    locations: [ref("planetoid", "clover-hollow"), ref("planetoid", "glimmer-grotto")],
    sellPrice: known(20),
  },
  {
    ...base("forage", "glow-mushroom", {
      name: "Glow Mushroom",
      jpn: "ひかりキノコ",
      description: "A pale mushroom that gives off a soft blue light at night.",
    }),
    locations: [ref("planetoid", "mossy-reach"), ref("planetoid", "glimmer-grotto")],
    seasons: ["spring", "autumn"],
    sellPrice: known(60),
  },
  {
    ...base("forage", "pine-resin", {
      name: "Pine Resin",
      description: "Sticky golden sap collected from old trees. Smells like a campfire.",
    }),
    locations: [ref("planetoid", "mossy-reach")],
    sellPrice: known(35),
  },
  {
    ...base("forage", "sea-glass", {
      name: "Sea Glass",
      description: "Frosted pebbles of glass polished by the waves. No two are the same color.",
    }),
    locations: [ref("planetoid", "pearl-shoal")],
    sellPrice: known(80),
  },
  {
    ...base("forage", "cotton-tuft", {
      name: "Cotton Tuft",
      description: "A fluffy white tuft that drifts across open fields on breezy days.",
    }),
    locations: [ref("planetoid", "clover-hollow"), ref("planetoid", "amber-dunes")],
    seasons: ["summer", "autumn"],
    sellPrice: known(25),
  },
  {
    ...base("forage", "amber-shard", {
      name: "Amber Shard",
      description: "A warm, honey-colored shard found half-buried in the sand.",
      patch: "0.2",
    }),
    locations: [ref("planetoid", "amber-dunes")],
    sellPrice: known(140),
  },
  {
    ...base("forage", "snow-crystal", {
      name: "Snow Crystal",
      description: "A six-pointed crystal that never melts, even indoors.",
      patch: "0.2",
    }),
    locations: [ref("planetoid", "frostwhistle")],
    seasons: ["winter"],
    sellPrice: unknown(),
  },
];
