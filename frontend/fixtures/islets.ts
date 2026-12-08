import type { Islet } from "@/types/game-data";
import { base, en, known, ref, unknown } from "./_helpers";

export const islets: Islet[] = [
  {
    ...base("islet", "minnow-shallows", {
      name: "Minnow Shallows",
      jpn: "こざかなのあさせ",
      description: "A ring of warm shallows where small fish gather around the reeds.",
    }),
    zone: { table: "islets", section: "lantern-reach" },
    galaxy: "hexia",
    type: "freshwater-fish",
    unlock: known(en("From the start")),
    tiers: en("Tier 1 60% · Tier 2 30% · Tier 3 10%"),
    creatures: [ref("critter", "moonfin-minnow"), ref("critter", "pebble-guppy")],
    specialties: [ref("crop", "sugar-turnip")],
  },
  {
    ...base("islet", "pim-landing", {
      name: "Encounter: Pim's Landing",
      description: "A quiet pier where a neighbor waits for passing voyagers.",
    }),
    galaxy: "taffeh",
    type: "encounter",
    unlock: unknown(),
    creatures: [],
    specialties: [],
    neighbor: ref("neighbor", "pim"),
  },
];
