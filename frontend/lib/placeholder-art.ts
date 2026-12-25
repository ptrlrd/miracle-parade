import { BIOMES, type Biome, type EntityKind } from "@/types/game-data";

export const ART_COLORS = [
  "paper",
  "leaf",
  "moss",
  "water",
  "sky",
  "night",
  "sand",
  "amber",
  "sun",
  "coral",
  "red",
  "rose",
  "plum",
  "lilac",
  "stone",
  "wood",
  "clay",
] as const;
export type ArtColor = (typeof ART_COLORS)[number];

export const GLYPHS = [
  "fish",
  "eel",
  "angler",
  "beetle",
  "bee",
  "firefly",
  "winged",
  "bird",
  "owl",
  "hedgehog",
  "frog",
  "gecko",
  "snail",
  "root",
  "taproot",
  "gourd",
  "wheat",
  "corn",
  "berry",
  "log",
  "clay",
  "mushroom",
  "drop",
  "shard",
  "crystal",
  "tuft",
  "chair",
  "bench",
  "table",
  "bed",
  "shelf",
  "lamp",
  "lantern",
  "stove",
  "hammock",
  "telescope",
  "rug",
  "chime",
  "vase",
  "sheet",
  "portrait",
  "planet",
  "stall",
  "hanger",
  "prize",
  "wardrobe",
  "basket",
] as const;
export type GlyphName = (typeof GLYPHS)[number];

export interface ArtSource {
  id: string;
  kind: EntityKind;
  category?: string;
  icon?: string;
  biome?: string;
  mood?: string;
  output?: { kind: EntityKind; id: string };
}

export interface ArtSpec {
  glyph: GlyphName;
  a: ArtColor;
  b: ArtColor;
  variant: number;
  mood?: string;
  biome?: Biome;
  inner?: ArtSpec;
}

const SHOP_KINDS: [string, GlyphName][] = [
  ["wardrobe", "wardrobe"],
  ["kiosk", "prize"],
  ["prize", "prize"],
  ["mart", "hanger"],
  ["goods", "stall"],
];

export function shopGlyph(slug: string | undefined): GlyphName {
  return SHOP_KINDS.find(([word]) => slug?.includes(word))?.[1] ?? "stall";
}

export function artSource(entity: {
  id: string;
  kind: EntityKind;
  slug?: string;
  icon?: string;
  category?: string;
  biome?: string;
  output?: { kind: EntityKind; id: string };
}): ArtSource {
  const category = entity.kind === "shop" ? shopGlyph(entity.slug) : entity.category;
  return {
    id: entity.id,
    kind: entity.kind,
    ...(entity.icon ? { icon: entity.icon } : {}),
    ...(category ? { category } : {}),
    ...(entity.biome ? { biome: entity.biome } : {}),
    ...(entity.output ? { output: { kind: entity.output.kind, id: entity.output.id } } : {}),
  };
}

const KEYWORDS: [string, GlyphName][] = [
  ["crystal-snail", "snail"],
  ["snow-crystal", "crystal"],
  ["angler", "angler"],
  ["eel", "eel"],
  ["ladybug", "beetle"],
  ["beetle", "beetle"],
  ["firefly", "firefly"],
  ["bee", "bee"],
  ["butterfly", "winged"],
  ["moth", "winged"],
  ["sparrow", "bird"],
  ["owl", "owl"],
  ["hedgehog", "hedgehog"],
  ["frog", "frog"],
  ["gecko", "gecko"],
  ["snail", "snail"],
  ["carrot", "taproot"],
  ["radish", "root"],
  ["turnip", "root"],
  ["melon", "gourd"],
  ["pumpkin", "gourd"],
  ["wheat", "wheat"],
  ["corn", "corn"],
  ["berry", "berry"],
  ["mushroom", "mushroom"],
  ["bench", "bench"],
  ["wood", "log"],
  ["clay", "clay"],
  ["resin", "drop"],
  ["glass", "shard"],
  ["shard", "shard"],
  ["crystal", "crystal"],
  ["cotton", "tuft"],
  ["telescope", "telescope"],
  ["bed", "bed"],
  ["lamp", "lamp"],
  ["lantern", "lantern"],
  ["rug", "rug"],
  ["table", "table"],
  ["chair", "chair"],
  ["throne", "chair"],
  ["bookshelf", "shelf"],
  ["stove", "stove"],
  ["hammock", "hammock"],
  ["chime", "chime"],
];

const BY_CATEGORY: Record<string, GlyphName> = {
  ingredient: "basket",
  fish: "fish",
  bug: "beetle",
  critter: "bird",
  basic: "chair",
  functional: "lamp",
  fixtures: "shelf",
  decor: "vase",
  greenery: "vase",
  outdoor: "hammock",
  facilities: "stove",
  plants: "vase",
  other: "table",
};

const BY_KIND: Record<EntityKind, GlyphName> = {
  neighbor: "portrait",
  critter: "bird",
  crop: "root",
  forage: "mushroom",
  furniture: "vase",
  clothing: "rug",
  recipe: "sheet",
  planetoid: "planet",
  currency: "shard",
  shop: "shelf",
  banner: "planet",
  "furniture-set": "vase",
  "outfit-set": "rug",
  item: "lantern",
  islet: "planet",
};

type Pair = [a: ArtColor, b: ArtColor];

const PALETTE: Record<GlyphName, Pair[]> = {
  fish: [
    ["water", "sky"],
    ["coral", "sand"],
    ["leaf", "sun"],
  ],
  eel: [["sky", "paper"]],
  angler: [["night", "sun"]],
  beetle: [
    ["red", "paper"],
    ["moss", "sun"],
    ["plum", "lilac"],
  ],
  bee: [["sun", "paper"]],
  firefly: [["clay", "sun"]],
  winged: [
    ["lilac", "rose"],
    ["water", "sun"],
    ["coral", "sand"],
  ],
  bird: [
    ["sand", "wood"],
    ["sky", "water"],
  ],
  owl: [["paper", "sky"]],
  hedgehog: [["wood", "sand"]],
  frog: [["leaf", "paper"]],
  gecko: [["sand", "amber"]],
  snail: [["lilac", "sand"]],
  root: [["rose", "paper"]],
  taproot: [["amber", "sun"]],
  gourd: [["leaf", "moss"]],
  wheat: [["sun", "amber"]],
  corn: [["sun", "leaf"]],
  berry: [["plum", "lilac"]],
  log: [["wood", "sand"]],
  clay: [["clay", "sand"]],
  mushroom: [["red", "paper"]],
  drop: [["amber", "sun"]],
  shard: [["water", "sky"]],
  crystal: [["sky", "paper"]],
  tuft: [["paper", "leaf"]],
  chair: [
    ["wood", "coral"],
    ["wood", "water"],
  ],
  bench: [["wood", "sand"]],
  table: [["wood", "sand"]],
  bed: [["wood", "night"]],
  shelf: [["wood", "coral"]],
  lamp: [["sun", "wood"]],
  lantern: [["water", "sun"]],
  stove: [["stone", "coral"]],
  hammock: [["coral", "sand"]],
  telescope: [["amber", "night"]],
  rug: [["night", "sun"]],
  chime: [["rose", "sand"]],
  vase: [
    ["water", "paper"],
    ["coral", "sand"],
  ],
  sheet: [["paper", "sand"]],
  portrait: [["sand", "coral"]],
  planet: [["leaf", "water"]],
  stall: [["coral", "sand"]],
  hanger: [["water", "sand"]],
  prize: [["plum", "sun"]],
  wardrobe: [["wood", "sand"]],
  basket: [["coral", "sand"]],
};

const TINTS: [string, Pair][] = [
  ["moon", ["paper", "sky"]],
  ["pebble", ["stone", "sand"]],
  ["starlit", ["night", "sun"]],
  ["stargazer", ["night", "sun"]],
  ["comet", ["coral", "sun"]],
  ["glassy", ["sky", "paper"]],
  ["dewdrop", ["red", "paper"]],
  ["lullaby", ["lilac", "sky"]],
  ["thistle", ["plum", "lilac"]],
  ["aurora", ["water", "rose"]],
  ["mosshop", ["moss", "paper"]],
  ["snowcap", ["paper", "sky"]],
  ["crystal-snail", ["sky", "sand"]],
  ["sugar", ["paper", "rose"]],
  ["frost", ["sky", "paper"]],
  ["sun-", ["amber", "moss"]],
  ["glow", ["water", "paper"]],
  ["amber", ["amber", "sun"]],
  ["seaside", ["water", "sand"]],
  ["nebula", ["plum", "lilac"]],
];

const BIOME_COLORS: Record<Biome, Pair> = {
  meadow: ["leaf", "water"],
  forest: ["moss", "leaf"],
  shore: ["sand", "water"],
  desert: ["amber", "sand"],
  tundra: ["paper", "sky"],
  cavern: ["plum", "lilac"],
  unknown: ["sky", "lilac"],
};

const FUR: ArtColor[] = ["sand", "clay", "paper", "stone", "rose", "lilac", "sky", "wood", "amber"];
const SCARF: ArtColor[] = ["coral", "water", "leaf", "plum", "sun", "night", "red"];

export function hashString(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function isBiome(value: string | undefined): value is Biome {
  return (BIOMES as readonly string[]).includes(value ?? "");
}

export function placeholderArt(source: ArtSource): ArtSpec {
  const hash = hashString(source.id);

  if (source.kind === "neighbor") {
    const v = hashString(`${source.id}:500`);
    return {
      glyph: "portrait",
      a: FUR[(v >>> 11) % FUR.length],
      b: SCARF[(v >>> 16) % SCARF.length],
      variant: (v % 4) + 4 * ((v >>> 3) % 6) + 24 * ((v >>> 7) % 3),
      ...(source.mood ? { mood: source.mood } : {}),
    };
  }

  if (source.kind === "planetoid") {
    const biome = isBiome(source.biome) ? source.biome : BIOMES[hash % BIOMES.length];
    const [a, b] = BIOME_COLORS[biome];
    return { glyph: "planet", a, b, variant: 0, biome };
  }

  if (source.kind === "recipe") {
    return {
      glyph: "sheet",
      a: "paper",
      b: "sand",
      variant: 0,
      inner: source.output
        ? placeholderArt({ id: source.output.id, kind: source.output.kind })
        : KEYWORDS.some(([word]) => source.id.includes(word))
          ? placeholderArt({ id: source.id, kind: "furniture" })
          : undefined,
    };
  }

  if (source.kind === "shop") {
    const glyph = (GLYPHS as readonly string[]).includes(source.category ?? "")
      ? (source.category as GlyphName)
      : "stall";
    const [a, b] = PALETTE[glyph][0];
    return { glyph, a, b, variant: 0 };
  }

  const glyph =
    KEYWORDS.find(([word]) => source.id.includes(word))?.[1] ??
    (source.category ? BY_CATEGORY[source.category] : undefined) ??
    (BY_KIND[source.kind] ?? "sheet");
  const pairs = PALETTE[glyph];
  const [a, b] =
    TINTS.find(([word]) => source.id.includes(word))?.[1] ?? pairs[(hash >>> 3) % pairs.length];
  return { glyph, a, b, variant: 0 };
}
