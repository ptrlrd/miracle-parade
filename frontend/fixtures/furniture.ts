import type { Furniture } from "@/types/game-data";
import { base, curated, known, ref, unknown } from "./_helpers";

export const furniture: Furniture[] = [
  {
    ...base("furniture", "stargazer-telescope", {
      name: "Stargazer Telescope",
      jpn: "ほしみの望遠鏡",
      description: "A brass telescope on a wooden tripod. Points at whatever is brightest tonight.",
    }),
    setTheme: known("Stargazer"),
    category: "decor",
    size: known({ w: 1, h: 1 }),
    sellPrice: known(600),
    recipe: ref("recipe", "stargazer-telescope-recipe"),
  },
  {
    ...base("furniture", "stargazer-bed", {
      name: "Stargazer Bed",
      description: "A deep blue bed with a canopy stitched with tiny constellations.",
    }),
    setTheme: known("Stargazer"),
    category: "basic",
    size: known({ w: 2, h: 3 }),
    sellPrice: known(950),
    recipe: ref("recipe", "stargazer-bed-recipe"),
  },
  {
    ...base("furniture", "stargazer-lamp", {
      name: "Stargazer Lamp",
      description: "A paper lamp shaped like a crescent moon. Gives a soft, sleepy light.",
    }),
    setTheme: known("Stargazer"),
    category: "functional",
    size: known({ w: 1, h: 1 }),
    sellPrice: known(320),
    recipe: ref("recipe", "stargazer-lamp-recipe"),
  },
  {
    ...base("furniture", "stargazer-rug", {
      name: "Stargazer Rug",
      description: "A round woven rug showing the night sky above Clover Hollow.",
    }),
    setTheme: known("Stargazer"),
    category: "decor",
    size: known({ w: 3, h: 3 }),
    sellPrice: known(280),
  },
  {
    ...base("furniture", "cottage-table", {
      name: "Cottage Table",
      jpn: "コテージテーブル",
      description: "A sturdy wooden table with a scalloped edge and room for four.",
    }),
    setTheme: known("Cottage"),
    category: "basic",
    size: known({ w: 2, h: 2 }),
    sellPrice: known(240),
    recipe: ref("recipe", "cottage-table-recipe"),
  },
  {
    ...base("furniture", "cottage-chair", {
      name: "Cottage Chair",
      description: "A simple chair with a heart cut into the backrest.",
    }),
    setTheme: known("Cottage"),
    category: "basic",
    size: known({ w: 1, h: 1 }),
    sellPrice: known(120),
    recipe: ref("recipe", "cottage-chair-recipe"),
  },
  {
    ...base("furniture", "cottage-bookshelf", {
      name: "Cottage Bookshelf",
      description: "Tall shelves crowded with well-read books and a trailing plant.",
    }),
    setTheme: known("Cottage"),
    category: "basic",
    size: known({ w: 2, h: 1 }),
    sellPrice: known(380),
    recipe: ref("recipe", "cottage-bookshelf-recipe"),
  },
  {
    ...base("furniture", "cottage-stove", {
      name: "Cottage Stove",
      description: "A cast-iron stove that keeps a kettle warm all day.",
    }),
    setTheme: known("Cottage"),
    category: "functional",
    size: known({ w: 1, h: 1 }),
    sellPrice: known(520),
    recipe: ref("recipe", "cottage-stove-recipe"),
  },
  {
    ...base("furniture", "seaside-hammock", {
      name: "Seaside Hammock",
      description: "A striped hammock strung between two driftwood posts.",
    }),
    setTheme: known("Seaside"),
    category: "outdoor",
    size: known({ w: 3, h: 1 }),
    sellPrice: known(300),
    recipe: ref("recipe", "seaside-hammock-recipe"),
  },
  {
    ...base("furniture", "seaside-lantern", {
      name: "Seaside Lantern",
      description:
        "A glass lantern with a firefly-warm glow, made for evening walks on the beach.",
    }),
    setTheme: known("Seaside"),
    category: "functional",
    size: known({ w: 1, h: 1 }),
    sellPrice: known(260),
    recipe: ref("recipe", "seaside-lantern-recipe"),
  },
  {
    ...base("furniture", "shell-chime", {
      name: "Shell Chime",
      description: "Strings of sea glass and shells that clink softly in the breeze.",
      patch: "0.2",
    }),
    setTheme: known("Seaside"),
    category: "decor",
    size: unknown(),
    sellPrice: known(210),
    recipe: ref("recipe", "shell-chime-recipe"),
  },
  {
    ...base("furniture", "driftwood-bench", {
      name: "Driftwood Bench",
      description: "A weathered bench wide enough for two neighbors and a picnic basket.",
      patch: "0.2",
    }),
    setTheme: curated("Seaside"),
    category: "basic",
    size: known({ w: 2, h: 1 }),
    sellPrice: unknown(),
  },
  {
    ...base("furniture", "nebula-throne", {
      name: "Nebula Throne",
      description: "Unconfirmed sample entry: a grand chair rumored for a future furniture set.",
      patch: "0.4",
      hidden: "held",
    }),
    setTheme: unknown(),
    category: "basic",
    size: unknown(),
    sellPrice: unknown(),
  },
];
