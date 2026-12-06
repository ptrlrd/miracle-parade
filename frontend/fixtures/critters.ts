import type { Critter } from "@/types/game-data";
import { base, corrected, known, ref, unknown } from "./_helpers";

const clover = ref("planetoid", "clover-hollow");
const mossy = ref("planetoid", "mossy-reach");
const pearl = ref("planetoid", "pearl-shoal");
const amber = ref("planetoid", "amber-dunes");
const frost = ref("planetoid", "frostwhistle");
const grotto = ref("planetoid", "glimmer-grotto");

export const critters: Critter[] = [
  {
    ...base("critter", "moonfin-minnow", {
      name: "Moonfin Minnow",
      jpn: "つきひれメダカ",
      description: "A tiny silver fish with a crescent-shaped tail. Swims in friendly schools.",
    }),
    category: "fish",
    rarity: known(1),
    sellPrice: known(30),
    spawn: [{ biomes: [clover, mossy] }],
  },
  {
    ...base("critter", "pebble-guppy", {
      name: "Pebble Guppy",
      description: "Speckled like a river stone and just as easy to overlook.",
    }),
    category: "fish",
    rarity: known(1),
    sellPrice: known(40),
    spawn: [{ biomes: [clover], seasons: ["spring", "summer"] }],
  },
  {
    ...base("critter", "starlit-koi", {
      name: "Starlit Koi",
      jpn: "ほしあかりゴイ",
      description: "A graceful koi whose scales shimmer like a clear night sky.",
    }),
    category: "fish",
    rarity: known(3),
    sellPrice: known(450),
    spawn: [{ biomes: [clover, mossy], hours: [[19, 4]], weather: ["clear", "starfall"] }],
  },
  {
    ...base("critter", "comet-carp", {
      name: "Comet Carp",
      description:
        "Leaves a streak of bubbles behind it. Only seems to appear when stars are falling.",
    }),
    category: "fish",
    rarity: known(4),
    sellPrice: known(1200),
    spawn: [{ biomes: [pearl], hours: [[20, 3]], weather: ["starfall"] }],
  },
  {
    ...base("critter", "glassy-eel", {
      name: "Glassy Eel",
      description: "Almost see-through. You notice its shadow before you notice the eel.",
    }),
    category: "fish",
    rarity: known(2),
    sellPrice: known(180),
    spawn: [
      { biomes: [pearl], seasons: ["summer", "autumn"], hours: [[16, 23]] },
      { biomes: [grotto] },
    ],
  },
  {
    ...base("critter", "lantern-angler", {
      name: "Lantern Angler",
      description: "Carries its own little lamp through the dark cave pools.",
      patch: "0.3",
    }),
    category: "fish",
    rarity: known(5),
    sellPrice: unknown(),
    spawn: [{ biomes: [grotto], hours: [[0, 6]] }],
  },
  {
    ...base("critter", "dewdrop-ladybug", {
      name: "Dewdrop Ladybug",
      description: "Its spots look like fresh drops of morning dew.",
    }),
    category: "bug",
    rarity: known(1),
    sellPrice: known(25),
    spawn: [{ biomes: [clover], seasons: ["spring", "summer"], hours: [[6, 12]] }],
  },
  {
    ...base("critter", "honeybell-bee", {
      name: "Honeybell Bee",
      jpn: "ハニーベルバチ",
      description: "A round, fuzzy bee that hums a soft bell-like note as it flies.",
    }),
    category: "bug",
    rarity: known(2),
    sellPrice: known(90),
    spawn: [
      {
        biomes: [clover, mossy],
        seasons: ["spring", "summer"],
        hours: [[8, 17]],
        weather: ["clear"],
      },
    ],
  },
  {
    ...base("critter", "lullaby-moth", {
      name: "Lullaby Moth",
      description: "Soft grey wings with a pattern like closed eyes. Drawn to lamplight.",
    }),
    category: "bug",
    rarity: known(2),
    sellPrice: known(110),
    spawn: [{ biomes: [mossy], hours: [[20, 5]] }],
  },
  {
    ...base("critter", "ember-firefly", {
      name: "Ember Firefly",
      description: "Glows a warm orange rather than green. Gathers near water on summer nights.",
    }),
    category: "bug",
    rarity: known(3),
    sellPrice: corrected(300, 280),
    spawn: [
      {
        biomes: [clover, pearl],
        seasons: ["summer"],
        hours: [[19, 2]],
        weather: ["clear", "mist"],
      },
    ],
  },
  {
    ...base("critter", "thistle-beetle", {
      name: "Thistle Beetle",
      description: "A spiky little beetle that rolls into a ball when startled.",
      patch: "0.2",
    }),
    category: "bug",
    rarity: known(2),
    sellPrice: known(150),
    spawn: [
      {
        biomes: [amber],
        hours: [
          [5, 10],
          [17, 21],
        ],
      },
    ],
  },
  {
    ...base("critter", "aurora-butterfly", {
      name: "Aurora Butterfly",
      description: "Its wings shift between green and violet as it turns in the cold air.",
      patch: "0.2",
    }),
    category: "bug",
    rarity: known(4),
    sellPrice: known(900),
    spawn: [{ biomes: [frost], seasons: ["winter"], weather: ["clear"] }],
  },
  {
    ...base("critter", "puffball-sparrow", {
      name: "Puffball Sparrow",
      jpn: "ふわふわスズメ",
      description: "More fluff than bird. Hops along fences looking for crumbs.",
    }),
    category: "critter",
    rarity: known(1),
    sellPrice: known(50),
    spawn: [{ biomes: [clover, mossy], hours: [[6, 18]] }],
  },
  {
    ...base("critter", "tumble-hedgehog", {
      name: "Tumble Hedgehog",
      description: "Curls up and rolls downhill for fun, then walks back up to do it again.",
    }),
    category: "critter",
    rarity: known(2),
    sellPrice: known(160),
    spawn: [{ biomes: [mossy], seasons: ["spring", "autumn"], hours: [[18, 24]] }],
  },
  {
    ...base("critter", "mosshop-frog", {
      name: "Mosshop Frog",
      description: "A small frog with a patch of real moss growing on its back. Loves rain.",
    }),
    category: "critter",
    rarity: known(2),
    sellPrice: known(120),
    spawn: [{ biomes: [mossy, clover], weather: ["rain", "mist"] }],
  },
  {
    ...base("critter", "dune-gecko", {
      name: "Dune Gecko",
      description: "Sand-colored and quick. Basks on warm rocks in the afternoon.",
      patch: "0.2",
    }),
    category: "critter",
    rarity: known(3),
    sellPrice: known(340),
    spawn: [{ biomes: [amber], hours: [[11, 17]], weather: ["clear"] }],
  },
  {
    ...base("critter", "snowcap-owl", {
      name: "Snowcap Owl",
      description: "A round white owl that watches travelers from the top of ice pillars.",
      patch: "0.2",
    }),
    category: "critter",
    rarity: unknown(),
    sellPrice: known(800),
    spawn: [{ biomes: [frost], hours: [[21, 5]] }],
  },
  {
    ...base("critter", "crystal-snail", {
      name: "Crystal Snail",
      description: "Its shell is a slow-growing crystal. Leaves a faintly glittering trail.",
      patch: "0.3",
    }),
    category: "critter",
    rarity: known(4),
    sellPrice: known(1000),
    spawn: [{ biomes: [grotto] }],
  },
  {
    ...base("critter", "void-ray", {
      name: "Void Ray",
      description: "Unconfirmed sample entry: a dark ray said to glide between planetoids.",
      patch: "0.4",
      hidden: "dormant",
    }),
    category: "fish",
    rarity: unknown(),
    sellPrice: unknown(),
    spawn: [{ biomes: [pearl] }],
  },
];
