import type { EntityRef, Neighbor, Personality } from "@/types/game-data";
import { base, corrected, en, known, ref, unknown } from "./_helpers";

interface NeighborInput {
  slug: string;
  name: string;
  jpn?: string;
  description: string;
  personality: Neighbor["personality"];
  birthday: Neighbor["birthday"];
  loved: EntityRef[];
  liked: EntityRef[];
  unlock: Neighbor["unlock"];
  patch?: string;
}

function neighbor(n: NeighborInput): Neighbor {
  return {
    ...base("neighbor", n.slug, n),
    personality: n.personality,
    birthday: n.birthday,
    lovedGifts: n.loved,
    likedGifts: n.liked,
    unlock: n.unlock,
  };
}

const p = (value: Personality) => known(value);
const bday = (month: number, day: number) => known({ month, day });

export const neighbors: Neighbor[] = [
  neighbor({
    slug: "mochi",
    name: "Mochi",
    jpn: "モチ",
    description: "The first neighbor to greet you. Bakes too much and shares all of it.",
    personality: p("cheerful"),
    birthday: bday(3, 14),
    loved: [ref("crop", "sugar-turnip"), ref("crop", "puff-wheat")],
    liked: [ref("crop", "bramble-berry"), ref("furniture", "cottage-stove")],
    unlock: known(en("Lives in Clover Hollow from the start.")),
  }),
  neighbor({
    slug: "pim",
    name: "Pim",
    jpn: "ピム",
    description: "Always halfway through a nap. Knows the best shady spots on every planetoid.",
    personality: p("sleepy"),
    birthday: bday(11, 2),
    loved: [ref("furniture", "seaside-hammock"), ref("critter", "lullaby-moth")],
    liked: [ref("forage", "cotton-tuft"), ref("crop", "moon-melon")],
    unlock: known(en("Lives in Clover Hollow from the start.")),
  }),
  neighbor({
    slug: "juniper",
    name: "Juniper",
    description: "A patient gardener who names every plant and remembers all of them.",
    personality: p("dreamy"),
    birthday: bday(4, 22),
    loved: [ref("crop", "moon-melon"), ref("forage", "glow-mushroom")],
    liked: [ref("crop", "star-carrot"), ref("critter", "honeybell-bee")],
    unlock: known(en("Moves in after you harvest 10 crops.")),
  }),
  neighbor({
    slug: "bracken",
    name: "Bracken",
    description: "Gruff woodcutter with a soft spot for small birds. Pretends not to like company.",
    personality: p("grumpy"),
    birthday: bday(10, 9),
    loved: [ref("forage", "pine-resin"), ref("critter", "puffball-sparrow")],
    liked: [ref("forage", "driftwood"), ref("furniture", "cottage-chair")],
    unlock: known(en("Meet him on Mossy Reach.")),
  }),
  neighbor({
    slug: "sorrel",
    name: "Sorrel",
    description: "Runs laps around the planetoid before breakfast and wants you to join.",
    personality: p("sporty"),
    birthday: bday(7, 5),
    loved: [ref("crop", "star-carrot"), ref("crop", "honey-corn")],
    liked: [ref("critter", "tumble-hedgehog"), ref("crop", "sugar-turnip")],
    unlock: known(en("Moves in after the star bridge is repaired.")),
  }),
  neighbor({
    slug: "nilo",
    name: "Nilo",
    jpn: "ニロ",
    description: "A quiet angler who talks to the fish and insists they talk back.",
    personality: p("dreamy"),
    birthday: bday(6, 18),
    loved: [ref("critter", "starlit-koi"), ref("critter", "comet-carp")],
    liked: [ref("critter", "moonfin-minnow"), ref("forage", "sea-glass")],
    unlock: known(en("Meet him at the lagoon on Pearl Shoal.")),
  }),
  neighbor({
    slug: "tansy",
    name: "Tansy",
    description: "Collects bugs, sketches them and lets every one of them go again.",
    personality: p("cheerful"),
    birthday: bday(5, 30),
    loved: [ref("critter", "aurora-butterfly"), ref("critter", "ember-firefly")],
    liked: [ref("critter", "dewdrop-ladybug"), ref("critter", "honeybell-bee")],
    unlock: known(en("Moves in after you log 5 bugs in the gallery.")),
  }),
  neighbor({
    slug: "quill",
    name: "Quill",
    description: "Keeps the planetoid's tiny library. Lends books and expects reviews.",
    personality: p("bookish"),
    birthday: corrected({ month: 1, day: 28 }, { month: 1, day: 27 }),
    loved: [ref("furniture", "cottage-bookshelf"), ref("furniture", "stargazer-lamp")],
    liked: [ref("forage", "pine-resin"), ref("crop", "frost-radish")],
    unlock: known(en("Moves in after you place 15 furniture items.")),
  }),
  neighbor({
    slug: "odette",
    name: "Odette",
    jpn: "オデット",
    description: "An amateur astronomer who stays up all night charting the Starsea.",
    personality: p("bookish"),
    birthday: bday(12, 21),
    loved: [ref("furniture", "stargazer-telescope"), ref("forage", "amber-shard")],
    liked: [ref("critter", "starlit-koi"), ref("forage", "snow-crystal")],
    unlock: known(en("Meet her during the first starfall night.")),
  }),
  neighbor({
    slug: "fennick",
    name: "Fennick",
    description: "A traveling trader from the dunes with a story for every item in his pack.",
    personality: p("cheerful"),
    birthday: bday(8, 12),
    loved: [ref("forage", "amber-shard"), ref("critter", "dune-gecko")],
    liked: [ref("critter", "thistle-beetle"), ref("crop", "sun-pumpkin")],
    unlock: known(en("Meet him on Amber Dunes.")),
    patch: "0.2",
  }),
  neighbor({
    slug: "marlow",
    name: "Marlow",
    description: "Beachcomber and tinkerer. Turns whatever washes ashore into something useful.",
    personality: unknown(),
    birthday: bday(9, 3),
    loved: [ref("forage", "sea-glass"), ref("furniture", "shell-chime")],
    liked: [ref("forage", "driftwood"), ref("critter", "glassy-eel")],
    unlock: known(en("Moves in after you unlock Pearl Shoal.")),
    patch: "0.2",
  }),
  neighbor({
    slug: "zuzu",
    name: "Zuzu",
    description: "Wears three scarves at once and still says it is not that cold.",
    personality: p("sleepy"),
    birthday: unknown(),
    loved: [ref("forage", "snow-crystal"), ref("critter", "snowcap-owl")],
    liked: [ref("crop", "frost-radish"), ref("furniture", "cottage-stove")],
    unlock: unknown(),
    patch: "0.2",
  }),
];
