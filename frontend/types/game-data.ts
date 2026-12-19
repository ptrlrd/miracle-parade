import type { Locale } from "@/i18n/locales";

export type { Locale };

export type Localized = Partial<Record<Locale, string>>;

export interface Field<T> {
  game?: T;
  override?: T;
  value: T | null;
}

export const ENTITY_KINDS = [
  "neighbor",
  "critter",
  "crop",
  "forage",
  "furniture",
  "clothing",
  "recipe",
  "planetoid",
  "currency",
  "shop",
  "banner",
  "furniture-set",
  "outfit-set",
  "item",
  "islet",
] as const;
export type EntityKind = (typeof ENTITY_KINDS)[number];

export interface EntityRef<K extends EntityKind = EntityKind> {
  kind: K;
  id: string;
}

export const VISIBILITIES = ["public", "unnamed", "held", "dormant"] as const;
export type Visibility = (typeof VISIBILITIES)[number];
export type HiddenVisibility = Exclude<Visibility, "public">;

export interface ExtraDetail {
  label: Localized;
  value: Localized;
  href?: string;
}

export interface EntityBase<K extends EntityKind = EntityKind> {
  extra?: ExtraDetail[];
  id: string;
  gameId?: string;
  slug: string;
  kind: K;
  catalogNo: number;
  name: Localized;
  description: Localized;
  icon?: string;
  visibility: Visibility;
  addedInPatch?: string;
  notes?: Localized;
  community?: boolean;
  machine?: string[];
}


export const SEASONS = ["spring", "summer", "autumn", "winter"] as const;
export type Season = (typeof SEASONS)[number];

export const WEATHERS = ["clear", "rain", "snow"] as const;
export type Weather = (typeof WEATHERS)[number];

export const BIOMES = [
  "meadow",
  "forest",
  "shore",
  "desert",
  "tundra",
  "cavern",
  "unknown",
] as const;
export type Biome = (typeof BIOMES)[number];

export const RARITIES = [1, 2, 3, 4, 5] as const;
export type Rarity = (typeof RARITIES)[number];

export type HourRange = [start: number, end: number];


export const PRONOUNS = ["he", "she", "they"] as const;
export type Pronouns = (typeof PRONOUNS)[number];
export const GALAXIES = ["hexia", "taffeh"] as const;
export type Galaxy = (typeof GALAXIES)[number];

export interface Birthday {
  month: number;
  day: number;
}

export const NEIGHBOR_ROLES = ["neighbor", "npc"] as const;
export type NeighborRole = (typeof NEIGHBOR_ROLES)[number];

export interface Neighbor extends EntityBase<"neighbor"> {
  pronouns?: Field<Pronouns>;
  galaxy?: Field<Galaxy>;
  birthday: Field<Birthday>;
  lovedGifts: EntityRef[];
  likedGifts: EntityRef[];
  dislikedGifts?: EntityRef[];
  unlock: Field<Localized>;
  partner?: EntityRef<"neighbor">;
  role?: NeighborRole;
}


export const CRITTER_CATEGORIES = ["fish", "bug", "critter"] as const;
export type CritterCategory = (typeof CRITTER_CATEGORIES)[number];

export interface SpawnRule {
  biomes: EntityRef<"planetoid">[];
  seasons?: Season[];
  hours?: HourRange[];
  weather?: Weather[];
}

export interface Critter extends EntityBase<"critter"> {
  category: CritterCategory;
  rarity: Field<Rarity>;
  sellPrice: Field<number>;
  spawn: SpawnRule[];
  creatureClass?: Localized;
  habitat?: string;
  classKey?: string;
  cooksInto?: EntityRef<"recipe">[];
}

export interface IngredientClass {
  key: string;
  name: Localized;
}

export interface Crop extends EntityBase<"crop"> {
  seasons: Season[];
  growthDays: Field<number>;
  regrows: Field<boolean>;
  seedPrice: Field<number>;
  sellPrice: Field<number>;
  countsAs?: IngredientClass[];
  cookingGrade?: 2 | 3;
  cooksInto?: EntityRef<"recipe">[];
}

export const FORAGE_SUB_CATEGORIES = ["flowers", "wild", "forageables", "materials"] as const;
export type ForageSubCategory = (typeof FORAGE_SUB_CATEGORIES)[number];

export interface Forage extends EntityBase<"forage"> {
  locations: EntityRef<"planetoid">[];
  subCategory?: ForageSubCategory;
  seasons?: Season[];
  sellPrice: Field<number>;
  shopPrice?: number;
  countsAs?: IngredientClass[];
  cookingGrade?: 2 | 3;
  cooksInto?: EntityRef<"recipe">[];
}


export const FURNITURE_CATEGORIES = [
  "basic",
  "functional",
  "fixtures",
  "decor",
  "greenery",
  "outdoor",
  "facilities",
  "plants",
  "other",
] as const;
export type FurnitureCategory = (typeof FURNITURE_CATEGORIES)[number];

export interface Furniture extends EntityBase<"furniture"> {
  setTheme: Field<string>;
  category: FurnitureCategory;
  size: Field<{ w: number; h: number }>;
  buyPrice?: Field<number>;
  sellPrice: Field<number>;
  recipe?: EntityRef<"recipe">;
  subCategory?: string;
}

export const CLOTHING_CATEGORIES = [
  "top",
  "bottom",
  "dress",
  "shoes",
  "socks",
  "hat",
  "accessory",
  "bag",
  "hair",
  "face",
  "other",
] as const;
export type ClothingCategory = (typeof CLOTHING_CATEGORIES)[number];

export interface Clothing extends EntityBase<"clothing"> {
  category: ClothingCategory;
  sellPrice: Field<number>;
}

export interface RecipeMaterial {
  item: EntityRef;
  qty: number;
}

export interface EntryLink {
  kind: EntityKind;
  id: string;
  slug: string;
  name: Localized;
  icon?: string;
  category?: string;
  sellPrice?: number;
}

export interface DishOption {
  name: Localized;
  classKey: string | null;
  expandable: boolean;
  partial: boolean;
  count: number;
  fits: EntryLink[];
}

export interface DishSlot {
  label: Localized;
  grade: "rare" | "stellar" | null;
  qty: number;
  options: DishOption[];
}

export type DishSource =
  | { type: "chef"; chefLevel: number }
  | { type: "neighbor"; neighbor: EntryLink }
  | { type: "obtained"; text: Localized }
  | { type: "secret" };

export interface DishPriceRange {
  min: number | null;
  max: number | null;
  complete: boolean;
}

export interface DishDetails {
  slots: DishSlot[];
  related: EntryLink[];
  lovedBy: EntryLink[];
  cookware?: Localized;
  source?: DishSource;
  sellPrice?: null;
  sellPriceRange?: DishPriceRange;
  sellPriceBonus?: number;
  topSellPrice?: null;
}

export interface Recipe extends EntityBase<"recipe"> {
  output?: EntityRef;
  outputQty: number;
  materials: RecipeMaterial[];
  unlock: Field<Localized>;
  dish?: DishDetails;
  taste?: ("sweet" | "savory")[];
}


export interface Planetoid extends EntityBase<"planetoid"> {
  biome: Biome;
  unlock: Field<Localized>;
}

export type Currency = EntityBase<"currency">;

export interface ShopStock {
  table: string;
  prefix: string;
}

export interface Shop extends EntityBase<"shop"> {
  keeper?: EntityRef<"neighbor">;
  currencies: EntityRef<"currency">[];
  stock?: ShopStock;
}

export const BANNER_STATUSES = ["current", "permanent", "past"] as const;
export type BannerStatus = (typeof BANNER_STATUSES)[number];

export interface BannerTable {
  table: string;
  section: string;
}

export interface BannerSchedule {
  start: string | null;
  end: string;
  timeBasis: "server" | "offset";
  utcOffset: number | null;
  endsAt: string;
  noticeId: string | null;
  noticeUrl: string | null;
}

export interface Banner extends EntityBase<"banner"> {
  currencies: EntityRef<"currency">[];
  tables: BannerTable[];
  featured: EntityRef[];
  status: BannerStatus;
  schedule?: BannerSchedule;
}

export interface FurnitureSet extends EntityBase<"furniture-set"> {
  pieces: EntityRef[];
}

export interface OutfitSet extends EntityBase<"outfit-set"> {
  pieces: EntityRef[];
}

export const ITEM_CATEGORIES = [
  "tool",
  "consumable",
  "farming",
  "gift-box",
  "blueprint",
  "story",
  "other",
] as const;
export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

export interface Item extends EntityBase<"item"> {
  category: ItemCategory;
  sellPrice: Field<number>;
  buyPrice: Field<number>;
  contents: RecipeMaterial[];
  related: EntityRef[];
  countsAs?: IngredientClass[];
  cookingGrade?: 2 | 3;
  cooksInto?: EntityRef<"recipe">[];
}

export const ISLET_TYPES = [
  "ore",
  "crop",
  "specialty",
  "saltwater-fish",
  "freshwater-fish",
  "mixed-fish",
  "insect",
  "shore",
  "gameplay",
  "encounter",
  "other",
] as const;
export type IsletType = (typeof ISLET_TYPES)[number];

export interface IsletZone {
  table: string;
  section: string;
}

export interface Islet extends EntityBase<"islet"> {
  zone?: IsletZone;
  galaxy?: Galaxy;
  type: IsletType;
  unlock: Field<Localized>;
  tiers?: Localized;
  creatures: EntityRef[];
  specialties: EntityRef[];
  neighbor?: EntityRef<"neighbor">;
}

export interface EntityByKind {
  neighbor: Neighbor;
  critter: Critter;
  crop: Crop;
  forage: Forage;
  furniture: Furniture;
  clothing: Clothing;
  recipe: Recipe;
  planetoid: Planetoid;
  currency: Currency;
  shop: Shop;
  banner: Banner;
  "furniture-set": FurnitureSet;
  "outfit-set": OutfitSet;
  item: Item;
  islet: Islet;
}
export type Entity = EntityByKind[EntityKind];

export const GALLERY_KINDS = ["critter", "crop", "forage"] as const;
export type GalleryKind = (typeof GALLERY_KINDS)[number];
export type GalleryEntity = EntityByKind[GalleryKind];
export type OmnidexEntity = GalleryEntity | Recipe;


export const CHANGE_TYPES = ["added", "updated", "corrected", "verified"] as const;
export type ChangeType = (typeof CHANGE_TYPES)[number];

export interface UpdateEntry {
  id: string;
  date: string;
  patch: string;
  entity: EntityRef;
  change: ChangeType;
  summary: Localized;
}
