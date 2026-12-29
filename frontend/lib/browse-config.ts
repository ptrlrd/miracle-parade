import type {
  BrowseBar,
  BrowseColumn,
  BrowseConfig,
  BrowseData,
  BrowseItem,
  BrowseLink,
  BrowseOption,
  BrowseSort,
  BrowseValue,
  PlateLine,
  SortValue,
} from "@/app/components/browse/types";
import type { MarkGlyphName } from "@/app/components/ui";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import type { Messages } from "@/i18n/messages";
import { levelAnchor } from "@/lib/chef-levels";
import { extraText, partLabel, type DishListing, type DishSource } from "@/lib/dish-listing";
import { CHEF_LEVELS_PATH, entityHref, isDish, type RouteSegment } from "@/lib/entity-links";
import { ingredientClasses, typeWithClass } from "@/lib/creature-class";
import { localize } from "@/lib/localize";
import { isletOpening, namedSpecialties } from "@/lib/islet-specialties";
import { tracksChests } from "@/lib/islet-chests";
import type { IsletZones } from "@/lib/islets";
import { NPC_PLACES, npcPlace, type NpcPlace } from "@/lib/npc-roles";
import { tagName, tagSlug, type TagDictionary } from "@/lib/tags";
import type { CardPrice, ItemFact } from "@/lib/item-cards";
import type { ShortSource } from "@/lib/source-names";
import type { StockSummary } from "@/lib/shop-stock";
import { unbroken } from "@/lib/size-text";
import type { HasFurniture } from "@/lib/inspo";
import type { ToolSkinGroups } from "@/lib/tool-skins";
import {
  OMNIDEX_CATEGORIES,
  OMNIDEX_LEGACY_TYPES,
  OMNIDEX_LINKS,
  OMNIDEX_TABS,
  omnidexCategoryOf,
  omnidexOrder,
  omnidexTab,
  type OmnidexCategory,
  type OmnidexTab,
} from "@/lib/omnidex-tabs";
import { artSource, type ArtSource } from "@/lib/placeholder-art";
import {
  BANNER_STATUSES,
  BIOMES,
  CLOTHING_CATEGORIES,
  FURNITURE_CATEGORIES,
  GALAXIES,
  ISLET_TYPES,
  ITEM_CATEGORIES,
  RARITIES,
  SEASONS,
  WEATHERS,
  type Banner,
  type BannerStatus,
  type Biome,
  type CritterCategory,
  type Entity,
  type EntityRef,
  type Field,
  type Furniture,
  type NeighborRole,
  type FurnitureSet,
  type Clothing,
  type ClothingCategory,
  type Currency,
  type FurnitureCategory,
  type OmnidexEntity,
  type HourRange,
  type Islet,
  type IsletType,
  type Item,
  type ItemCategory,
  type Localized,
  type Neighbor,
  type OutfitSet,
  type Galaxy,
  type Pronouns,
  type Planetoid,
  type Recipe,
  type ScenePicture,
  type Season,
  type Shop,
  type TagId,
  type Weather,
} from "@/types/game-data";

export type BrowseMessageKey =
  | `season.${Season}`
  | `weather.${Weather}`
  | `biome.${Biome}`
  | `pronouns.${Pronouns}`
  | `galaxy.${Galaxy}`
  | `neighborRole.${NeighborRole}`
  | `bannerStatus.${BannerStatus}`
  | `critterCategory.${CritterCategory}`
  | `omnidex.tabs.${OmnidexTab}`
  | `omnidex.categories.${OmnidexCategory}`
  | `omnidex.links.${(typeof OMNIDEX_LINKS)[number]["key"]}`
  | `kinds.${Entity["kind"]}`
  | "common.unknown"
  | "common.yes"
  | "common.no"
  | "common.allDay"
  | "common.anySeason"
  | "common.anyWeather"
  | `furnitureCategory.${FurnitureCategory}`
  | `clothingCategory.${ClothingCategory}`
  | `itemCategory.${ItemCategory}`
  | `isletType.${IsletType}`
  | `recipeType.${"crafting" | "cooking"}`
  | "recipeFinder.chefLevel"
  | `browse.labels.${BrowseLabelKey}`
  | `browse.directories.${RouteSegment}.${"noun" | "intro" | "searchPlaceholder"}`
  | "browse.skinCount"
  | "browse.itemBox"
  | "browse.itemGrows"
  | `detail.sourceShort.${ShortSource["key"]}`
  | "browse.skinOf"
  | "browse.growthDays"
  | "browse.growthRegrows"
  | "browse.pieceCount"
  | "browse.notCraftable"
  | "browse.hours"
  | `browse.requestOption.${(typeof REQUEST_KINDS)[number]}`
  | "detail.islet.meet"
  | "detail.islet.fishCount"
  | "detail.islet.creatureCount"
  | "detail.islet.openAfter"
  | "shopStock.itemCount"
  | "shopStock.priceRange"
  | "shopStock.singlePrice"
  | `npcPlace.${NpcPlace}`
  | "nav.starsea-call";
export type Translator = (key: BrowseMessageKey, values?: Record<string, string | number>) => string;

export type BrowseLabelKey = keyof Messages["browse"]["labels"];

export interface BrowseContext {
  locale: Locale;
  t: Translator;
  get: (ref: EntityRef) => Entity | undefined;
  all: readonly Entity[];
  dishes?: ReadonlyMap<string, DishListing>;
  shopPrices?: ReadonlyMap<string, number>;
  shopStock?: ReadonlyMap<string, StockSummary>;
  tags?: TagDictionary;
  toolSkins?: ToolSkinGroups;
  itemFacts?: ReadonlyMap<string, ItemFact>;
  meetLocale?: Locale;
  npcRole?: (npc: Neighbor) => string;
  isletZones?: IsletZones;
  hasFurniture?: HasFurniture;
}

export interface FacetDef<E> {
  key: string;
  bar?: boolean;
  label: BrowseLabelKey;
  options: (ctx: BrowseContext, entities: readonly E[]) => BrowseOption[];
  values: (entity: E, ctx: BrowseContext) => string[];
}

export interface FieldDef<E> {
  key: string;
  label: BrowseLabelKey;
  value: (entity: E, ctx: BrowseContext) => BrowseValue;
}

export interface GroupDef<E> {
  options: (ctx: BrowseContext) => BrowseOption[];
  value: (entity: E, ctx: BrowseContext) => string;
}

export interface DirectoryDef<E extends Entity> {
  segment: RouteSegment;
  facets: FacetDef<E>[];
  primary?: string[];
  fields: FieldDef<E>[];
  sortValues: Record<string, (entity: E, ctx: BrowseContext) => SortValue>;
  sorts: (Omit<BrowseSort, "label"> & { label: BrowseLabelKey })[];
  layout?: BrowseConfig["layout"];
  plate: PlateLine[];
  namedFields?: string[];
  preview: BrowseConfig["preview"];
  columns: BrowseColumn[];
  stops?: string[];
  rarity?: (entity: E) => number | null | undefined;
  hours?: (entity: E) => HourRange[] | null;
  scene?: (entity: E) => ScenePicture | undefined;
  pieceIds?: (entity: E) => string[];
  chests?: (entity: E) => boolean;
  bar?: (ctx: BrowseContext) => BrowseBar;
  groups?: GroupDef<E>;
  defaultSort?: { key: string; field: string; label?: BrowseLabelKey };
  numbered?: boolean;
  keywords?: (entity: E, ctx: BrowseContext) => string[];
  variant?: (entity: E, ctx: BrowseContext) => boolean;
  art?: (entity: E, ctx: BrowseContext) => ArtSource;
}

export const UNKNOWN = "unknown";
export const SPENT_AT = "Where you spend it";
const POOL_SPEND = /^That pool's/;

const NONE: BrowseValue = { type: "none" };

const text = (value: string, glyph?: MarkGlyphName): BrowseValue =>
  glyph ? { type: "text", text: value, glyph } : { type: "text", text: value };
const tags = (...list: string[]): BrowseValue => ({ type: "tags", tags: list });

function formatNumber(value: number, ctx: BrowseContext): string {
  return new Intl.NumberFormat(HTML_LANG[ctx.locale]).format(value);
}

function priceField(field: Field<number>, ctx: BrowseContext): BrowseValue {
  return field.value === null ? NONE : text(formatNumber(field.value, ctx), "price");
}

function localizedField(field: Field<Localized>, ctx: BrowseContext): BrowseValue {
  return field.value === null ? NONE : text(localize(field.value, ctx.locale));
}

function toLink(ref: EntityRef, ctx: BrowseContext, qty?: number): BrowseLink | null {
  const target = ctx.get(ref);
  if (!target) return null;
  return {
    label: localize(target.name, ctx.locale),
    href: entityHref(target, ctx.hasFurniture),
    art: artSource(target),
    ...(qty === undefined ? {} : { qty }),
    kindLabel: ctx.t(`kinds.${target.kind}`),
    description: localize(target.description, ctx.locale),
  };
}

function links(refs: readonly EntityRef[], ctx: BrowseContext): BrowseValue {
  const list = refs.map((ref) => toLink(ref, ctx)).filter((l): l is BrowseLink => l !== null);
  return list.length > 0 ? { type: "links", links: list } : NONE;
}

function monthName(month: number, ctx: BrowseContext, style: "long" | "short" = "long"): string {
  return new Intl.DateTimeFormat(HTML_LANG[ctx.locale], { month: style, timeZone: "UTC" }).format(
    new Date(Date.UTC(2024, month - 1, 1)),
  );
}

function formatBirthday(month: number, day: number, ctx: BrowseContext): string {
  return new Intl.DateTimeFormat(HTML_LANG[ctx.locale], {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(2024, month - 1, day)));
}

function formatHours([start, end]: HourRange, ctx: BrowseContext): string {
  const hh = (hour: number) => `${String(hour).padStart(2, "0")}:00`;
  return ctx.t("browse.hours", { start: hh(start), end: hh(end) });
}

function unique<T>(list: readonly T[]): T[] {
  return [...new Set(list)];
}

export function tagFacet<E extends Entity>(
  key: string,
  label: BrowseLabelKey,
  read: (entity: E) => readonly TagId[],
): FacetDef<E> {
  return {
    key,
    label,
    options: (ctx, entities) => {
      const dictionary: TagDictionary = ctx.tags ?? new Map();
      const ids = unique(entities.flatMap((entity) => read(entity)));
      return ids
        .map((id) => ({ value: tagSlug(id), label: tagName(dictionary, id, ctx.locale) }))
        .sort((a, b) => a.label.localeCompare(b.label, HTML_LANG[ctx.locale]));
    },
    values: (entity) => read(entity).map(tagSlug),
  };
}

function seasonOptions(ctx: BrowseContext): BrowseOption[] {
  return SEASONS.map((s) => ({ value: s, label: ctx.t(`season.${s}`), glyph: s }));
}

function biomeOptions(ctx: BrowseContext): BrowseOption[] {
  return BIOMES.map((b) => ({ value: b, label: ctx.t(`biome.${b}`) }));
}

const neighbors: DirectoryDef<Neighbor> = {
  segment: "neighbors",
  facets: [
    {
      key: "galaxy",
      label: "galaxy",
      options: (ctx) => GALAXIES.map((g) => ({ value: g, label: ctx.t(`galaxy.${g}`) })),
      values: (n) => [n.galaxy?.value ?? UNKNOWN],
    },
    {
      key: "month",
      label: "birthdayMonth",
      options: (ctx) =>
        Array.from({ length: 12 }, (_, i) => ({
          value: String(i + 1),
          label: monthName(i + 1, ctx, "short"),
        })),
      values: (n) => [n.birthday.value ? String(n.birthday.value.month) : UNKNOWN],
    },
  ],
  fields: [
    {
      key: "pronouns",
      label: "pronouns",
      value: (n, ctx) => {
        const p = n.pronouns?.value ?? null;
        return p === null ? NONE : tags(ctx.t(`pronouns.${p}`));
      },
    },
    {
      key: "galaxy",
      label: "galaxy",
      value: (n, ctx) => {
        const g = n.galaxy?.value ?? null;
        return g === null ? NONE : tags(ctx.t(`galaxy.${g}`));
      },
    },
    {
      key: "birthday",
      label: "birthday",
      value: (n, ctx) => {
        const b = n.birthday.value;
        return b === null ? NONE : text(formatBirthday(b.month, b.day, ctx), "birthday");
      },
    },
    { key: "loved", label: "loved", value: (n, ctx) => links(n.lovedGifts, ctx) },
    { key: "liked", label: "liked", value: (n, ctx) => links(n.likedGifts, ctx) },
    { key: "disliked", label: "disliked", value: (n, ctx) => links(n.dislikedGifts ?? [], ctx) },
    { key: "unlock", label: "unlock", value: (n, ctx) => localizedField(n.unlock, ctx) },
  ],
  sortValues: {
    birthday: (n) => (n.birthday.value ? n.birthday.value.month * 100 + n.birthday.value.day : null),
  },
  sorts: [{ key: "birthday", label: "sortBirthday", field: "birthday", dir: "asc" }],
  plate: [{ left: ["birthday"] }, { left: ["loved"], draw: "gift" }],
  preview: {
    tags: ["galaxy", "pronouns"],
    facts: ["birthday", "loved", "liked", "disliked", "unlock"],
  },
  columns: [
    { field: "galaxy", stack: true, nowrap: true },
    { field: "birthday", sortField: "birthday" },
    { field: "loved", stack: true, glyph: "gift" },
    { field: "liked", stack: true, wideOnly: true },
  ],
  keywords: (n, ctx) => (n.galaxy?.value ? [ctx.t(`galaxy.${n.galaxy.value}`)] : []),
};

function rankedBy<E extends Entity>(groups: GroupDef<E>): (entity: E, ctx: BrowseContext) => number {
  return (entity, ctx) => {
    const options = groups.options(ctx);
    const at = options.findIndex((option) => option.value === groups.value(entity, ctx));
    return (at < 0 ? options.length : at) * GROUP_SPAN + entity.catalogNo;
  };
}

const GROUP_SPAN = 100_000;
const NPC_FIELDS = new Set(["pronouns", "birthday"]);
const npcGroups: GroupDef<Neighbor> = {
  options: (ctx) => NPC_PLACES.map((place) => ({ value: place, label: ctx.t(`npcPlace.${place}`) })),
  value: npcPlace,
};

const npcs: DirectoryDef<Neighbor> = {
  segment: "npcs",
  facets: [],
  fields: [
    {
      key: "role",
      label: "role",
      value: (npc, ctx) => {
        const role = ctx.npcRole?.(npc) ?? "";
        return role ? text(role) : NONE;
      },
    },
    ...neighbors.fields.filter((field) => NPC_FIELDS.has(field.key)),
  ],
  sortValues: { ...neighbors.sortValues, place: rankedBy(npcGroups) },
  defaultSort: { key: "catalog", field: "place" },
  groups: npcGroups,
  sorts: neighbors.sorts,
  plate: [{ left: ["role"], wrap: true }],
  preview: { tags: ["pronouns"], facts: ["birthday"] },
  columns: [{ field: "role", stack: true }, { field: "pronouns", stack: true }, { field: "birthday", sortField: "birthday" }],
  keywords: () => [],
};

function galleryTypeLabel(tab: OmnidexTab, ctx: BrowseContext): string {
  return ctx.t(`omnidex.tabs.${tab}`);
}

function galleryBar(ctx: BrowseContext): BrowseBar {
  return {
    categoryFacet: "cat",
    tabFacet: "type",
    categories: OMNIDEX_CATEGORIES.map((category) => ({
      value: category.key,
      label: ctx.t(`omnidex.categories.${category.key}`),
      tabs: [...category.tabs],
    })),
    legacy: Object.fromEntries(Object.entries(OMNIDEX_LEGACY_TYPES).map(([type, tabs]) => [type, [...tabs]])),
    links: OMNIDEX_LINKS.map((link) => ({ label: ctx.t(`omnidex.links.${link.key}`), href: link.href })),
  };
}

const DISH_TYPE_LABEL = "Dish type";

function dishTypeText(e: OmnidexEntity, locale: Locale): string | null {
  if (e.kind !== "recipe") return null;
  const row = e.extra?.find((detail) => detail.label.eng === DISH_TYPE_LABEL);
  return (row && localize(row.value, locale)) || null;
}

function galleryClassOptions(ctx: BrowseContext, entities: readonly OmnidexEntity[]): BrowseOption[] {
  const named = new Map<string, string>();
  for (const e of entities) {
    for (const each of ingredientClasses(e)) {
      const name = localize(each.name, ctx.locale);
      if (name) named.set(each.key, name);
    }
  }
  return [...named]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label, HTML_LANG[ctx.locale]));
}

function gallerySeasons(e: OmnidexEntity): Season[] {
  if (e.kind === "crop") return e.seasons;
  if (e.kind === "forage") return e.seasons ?? [...SEASONS];
  if (e.kind !== "critter") return [];
  return unique(e.spawn.flatMap((rule) => rule.seasons ?? SEASONS));
}

function galleryWeather(e: OmnidexEntity): Weather[] {
  if (e.kind !== "critter") return [];
  return unique(e.spawn.flatMap((rule) => rule.weather ?? WEATHERS));
}

function galleryPlanetoids(e: OmnidexEntity): EntityRef<"planetoid">[] {
  const refs =
    e.kind === "critter" ? e.spawn.flatMap((rule) => rule.biomes) : e.kind === "forage" ? e.locations : [];
  const seen = new Set<string>();
  return refs.filter((ref) => (seen.has(ref.id) ? false : (seen.add(ref.id), true)));
}

export function galleryHours(e: OmnidexEntity): HourRange[] | null {
  if (e.kind !== "critter" || e.spawn.length === 0) return null;
  if (e.spawn.some((rule) => !rule.hours?.length)) return null;
  const seen = new Set<string>();
  return e.spawn
    .flatMap((rule) => rule.hours ?? [])
    .filter((range) => {
      const key = range.join("-");
      return seen.has(key) ? false : (seen.add(key), true);
    });
}

const gallery: DirectoryDef<OmnidexEntity> = {
  segment: "gallery",
  primary: ["season", "rarity"],
  bar: galleryBar,
  defaultSort: { key: "game", field: "game", label: "sortOmnidex" },
  numbered: true,
  facets: [
    {
      key: "cat",
      label: "type",
      bar: true,
      options: (ctx) =>
        OMNIDEX_CATEGORIES.map((category) => ({
          value: category.key,
          label: ctx.t(`omnidex.categories.${category.key}`),
        })),
      values: (e) => [omnidexCategoryOf(omnidexTab(e)) ?? "fauna"],
    },
    {
      key: "type",
      label: "type",
      bar: true,
      options: (ctx) => OMNIDEX_TABS.map((tab) => ({ value: tab, label: galleryTypeLabel(tab, ctx) })),
      values: (e) => [omnidexTab(e)],
    },
    {
      key: "class",
      label: "countsAs",
      options: galleryClassOptions,
      values: (e) => ingredientClasses(e).map((each) => each.key),
    },
    {
      key: "rarity",
      label: "rarity",
      options: () => RARITIES.map((r) => ({ value: String(r), label: String(r), rarity: r })),
      values: (e) => (e.kind === "critter" ? [String(e.rarity.value ?? 1)] : []),
    },
    {
      key: "season",
      label: "season",
      options: seasonOptions,
      values: gallerySeasons,
    },
    {
      key: "weather",
      label: "weather",
      options: (ctx) =>
        WEATHERS.map((w) => ({ value: w, label: ctx.t(`weather.${w}`), glyph: w })),
      values: galleryWeather,
    },
    {
      key: "planet",
      label: "where",
      options: (ctx) =>
        ctx.all
          .filter((p): p is Planetoid => p.kind === "planetoid")
          .map((p) => ({ value: p.slug, label: localize(p.name, ctx.locale), aliases: [p.id] })),
      values: (e, ctx) => galleryPlanetoids(e).flatMap((ref) => ctx.get(ref)?.slug ?? []),
    },
  ],
  fields: [
    {
      key: "type",
      label: "type",
      value: (e, ctx) => {
        return tags(typeWithClass(e, galleryTypeLabel(omnidexTab(e), ctx), ctx.locale));
      },
    },
    {
      key: "rarity",
      label: "rarity",
      value: (e) => {
        if (e.kind !== "critter") return NONE;
        return { type: "rarity", value: e.rarity.value ?? 1 };
      },
    },
    { key: "price", label: "sellPrice", value: (e, ctx) => (e.kind === "recipe" ? NONE : priceField(e.sellPrice, ctx)) },
    {
      key: "dish",
      label: "dishType",
      value: (e, ctx) => {
        const type = dishTypeText(e, ctx.locale);
        return type ? tags(type) : NONE;
      },
    },
    {
      key: "seasons",
      label: "seasons",
      value: (e) => ({
        type: "seasons",
        seasons: SEASONS.filter((s) => gallerySeasons(e).includes(s)),
      }),
    },
    {
      key: "weather",
      label: "weather",
      value: (e) => {
        if (e.kind !== "critter") return NONE;
        const weather = galleryWeather(e);
        return { type: "weather", weather: WEATHERS.filter((w) => weather.includes(w)) };
      },
    },
    {
      key: "hours",
      label: "hours",
      value: (e, ctx) => {
        if (e.kind !== "critter") return NONE;
        if (e.spawn.some((rule) => !rule.hours)) return text(ctx.t("common.allDay"), "any");
        return text(unique(e.spawn.flatMap((rule) => (rule.hours ?? []).map((range) => formatHours(range, ctx)))).join(", "));
      },
    },
    { key: "where", label: "where", value: (e, ctx) => links(galleryPlanetoids(e), ctx) },
    {
      key: "growth",
      label: "growth",
      value: (e, ctx) => {
        if (e.kind !== "crop") return NONE;
        if (e.growthDays.value === null) return NONE;
        const days = e.growthDays.value;
        return text(ctx.t(e.regrows.value ? "browse.growthRegrows" : "browse.growthDays", { days }));
      },
    },
  ],
  sortValues: {
    game: (e) => omnidexOrder(omnidexTab(e), e.catalogNo),
    price: (e) => (e.kind === "recipe" ? null : e.sellPrice.value),
    rarity: (e) => (e.kind === "critter" ? (e.rarity.value ?? 1) : null),
  },
  sorts: [
    { key: "price-desc", label: "sortPriceHigh", field: "price", dir: "desc" },
    { key: "price-asc", label: "sortPriceLow", field: "price", dir: "asc" },
    { key: "rarity-desc", label: "sortRarityHigh", field: "rarity", dir: "desc" },
    { key: "rarity-asc", label: "sortRarityLow", field: "rarity", dir: "asc" },
  ],
  plate: [{ left: ["seasons", "dish"] }, { left: ["where", "growth"], right: "price" }],
  preview: {
    tags: ["type"],
    facts: ["dish", "price", "seasons", "hours", "weather", "where", "growth"],
  },
  columns: [
    { field: "type", stack: true },
    { field: "rarity", sortField: "rarity", stack: true },
    { field: "seasons", stack: true },
    { field: "dish", stack: true, wideOnly: true },
    { field: "where", stack: true },
    { field: "price", sortField: "price", align: "right" },
  ],
  rarity: (e) => (e.kind === "critter" ? e.rarity.value : undefined),
  hours: galleryHours,
  keywords: (e, ctx) => [
    galleryTypeLabel(omnidexTab(e), ctx),
    dishTypeText(e, ctx.locale) ?? "",
    ...ingredientClasses(e).map((each) => localize(each.name, ctx.locale)),
  ],
};

export const REQUEST_KINDS = ["potted", "table"] as const;

const requestPiecesByList = new WeakMap<readonly Entity[], Map<string, string[]>>();

function requestPieces(ctx: BrowseContext): Map<string, string[]> {
  const cached = requestPiecesByList.get(ctx.all);
  if (cached) return cached;
  const pieces = new Map<string, string[]>();
  for (const entity of ctx.all) {
    const request = entity.kind === "neighbor" ? entity.houseRequest?.value : undefined;
    if (!request) continue;
    for (const piece of request.category.qualifying) {
      const kinds = pieces.get(piece.id) ?? [];
      if (!kinds.includes(request.category.kind)) kinds.push(request.category.kind);
      pieces.set(piece.id, kinds);
    }
  }
  requestPiecesByList.set(ctx.all, pieces);
  return pieces;
}

export function furnitureTypeValue(f: Pick<Furniture, "subCategory">): string | null {
  const value = (f.subCategory ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return value || null;
}

function furnitureTypeLabel(f: Furniture, locale: Locale): string {
  const row = f.extra?.find((detail) => detail.label.eng === "Type");
  return (row && localize(row.value, locale)) || f.subCategory || "";
}

export function furnitureTypeOptions(entities: readonly Furniture[], locale: Locale): BrowseOption[] {
  const seen = new Map<string, { label: string; category: number }>();
  for (const f of entities) {
    const value = furnitureTypeValue(f);
    if (value && !seen.has(value)) {
      seen.set(value, { label: furnitureTypeLabel(f, locale), category: FURNITURE_CATEGORIES.indexOf(f.category) });
    }
  }
  return [...seen]
    .sort(([, a], [, b]) => a.category - b.category || a.label.localeCompare(b.label, HTML_LANG[locale]))
    .map(([value, { label }]) => ({ value, label }));
}

const furniture: DirectoryDef<Furniture> = {
  segment: "furniture",
  primary: ["category", "craftable"],
  facets: [
    {
      key: "set",
      label: "set",
      options: (_ctx, entities) =>
        unique(entities.map((f) => f.setTheme.value).filter((s): s is string => s !== null))
          .sort()
          .map((set) => ({ value: set, label: set })),
      values: (f) => [f.setTheme.value ?? UNKNOWN],
    },
    {
      key: "category",
      label: "category",
      options: (ctx) =>
        FURNITURE_CATEGORIES.map((c) => ({ value: c, label: ctx.t(`furnitureCategory.${c}`) })),
      values: (f) => [f.category],
    },
    {
      key: "type",
      label: "type",
      options: (ctx, entities) => furnitureTypeOptions(entities, ctx.locale),
      values: (f) => {
        const value = furnitureTypeValue(f);
        return value ? [value] : [];
      },
    },
    {
      key: "request",
      label: "request",
      options: (ctx) => {
        const wanted = new Set([...requestPieces(ctx).values()].flat());
        return REQUEST_KINDS.filter((kind) => wanted.has(kind)).map((kind) => ({
          value: kind,
          label: ctx.t(`browse.requestOption.${kind}`),
        }));
      },
      values: (f, ctx) => requestPieces(ctx).get(f.id) ?? [],
    },
    tagFacet<Furniture>("color", "color", (f) => f.colors?.value ?? []),
    tagFacet<Furniture>("material", "material", (f) => f.materials?.value ?? []),
    tagFacet<Furniture>("kind", "kind", (f) =>
      [f.slot?.value, f.subType?.value, f.leafType?.value].filter((id): id is TagId => Boolean(id)),
    ),
    {
      key: "craftable",
      label: "craftable",
      options: (ctx) => [
        { value: "yes", label: ctx.t("common.yes") },
        { value: "no", label: ctx.t("common.no") },
      ],
      values: (f, ctx) => [f.recipe && ctx.get(f.recipe) ? "yes" : "no"],
    },
  ],
  fields: [
    {
      key: "category",
      label: "category",
      value: (f, ctx) => tags(ctx.t(`furnitureCategory.${f.category}`)),
    },
    {
      key: "set",
      label: "set",
      value: (f) => (f.setTheme.value === null ? NONE : tags(f.setTheme.value)),
    },
    {
      key: "size",
      label: "size",
      value: (f) => (f.size.value === null ? NONE : text(unbroken(`${f.size.value.w} × ${f.size.value.h}`))),
    },
    { key: "price", label: "sellPrice", value: (f, ctx) => priceField(f.sellPrice, ctx) },
    {
      key: "recipe",
      label: "recipe",
      value: (f, ctx) => {
        if (!f.recipe) return text(ctx.t("browse.notCraftable"));
        const value = links([f.recipe], ctx);
        return value.type === "none" ? text(ctx.t("browse.notCraftable")) : value;
      },
    },
    {
      key: "materials",
      label: "materials",
      value: (f, ctx) => {
        const recipe = f.recipe && ctx.get(f.recipe);
        if (!recipe || recipe.kind !== "recipe") return NONE;
        return recipeMaterials(recipe, ctx);
      },
    },
  ],
  sortValues: {
    price: (f) => f.sellPrice.value,
  },
  sorts: [
    { key: "price-desc", label: "sortPriceHigh", field: "price", dir: "desc" },
    { key: "price-asc", label: "sortPriceLow", field: "price", dir: "asc" },
  ],
  plate: [{ left: ["set"] }, { left: ["size"], right: "price" }],
  preview: { tags: ["category", "set"], facts: ["price", "size", "recipe", "materials"] },
  columns: [
    { field: "set", stack: true },
    { field: "category", stack: true },
    { field: "size", stack: true },
    { field: "recipe", stack: true },
    { field: "price", sortField: "price", align: "right" },
  ],
  keywords: (f, ctx) => [ctx.t(`furnitureCategory.${f.category}`), f.setTheme.value ?? ""],
};

const clothing: DirectoryDef<Clothing> = {
  segment: "clothing",
  facets: [
    {
      key: "category",
      label: "category",
      options: (ctx) =>
        CLOTHING_CATEGORIES.map((c) => ({ value: c, label: ctx.t(`clothingCategory.${c}`) })),
      values: (c) => [c.category],
    },
    tagFacet<Clothing>("color", "color", (c) => c.colors?.value ?? []),
    tagFacet<Clothing>("material", "material", (c) => c.materials?.value ?? []),
    tagFacet<Clothing>("style", "style", (c) => c.styles?.value ?? []),
    tagFacet<Clothing>("type", "type", (c) =>
      [c.slot?.value, c.subType?.value].filter((id): id is TagId => Boolean(id)),
    ),
  ],
  fields: [
    {
      key: "category",
      label: "category",
      value: (c, ctx) => tags(ctx.t(`clothingCategory.${c.category}`)),
    },
    { key: "price", label: "sellPrice", value: (c, ctx) => priceField(c.sellPrice, ctx) },
  ],
  sortValues: {
    price: (c) => c.sellPrice.value,
  },
  sorts: [
    { key: "price-desc", label: "sortPriceHigh", field: "price", dir: "desc" },
    { key: "price-asc", label: "sortPriceLow", field: "price", dir: "asc" },
  ],
  plate: [{ left: ["category"], right: "price" }],
  preview: { tags: ["category"], facts: ["price"] },
  columns: [
    { field: "category", stack: true },
    { field: "price", sortField: "price", align: "right" },
  ],
  keywords: (c, ctx) => [ctx.t(`clothingCategory.${c.category}`)],
};

const UNSELLABLE_ITEMS: ReadonlySet<string> = new Set(["tool", "story", "gift-box", "blueprint", "other"]);

function itemPriceText(price: CardPrice, ctx: BrowseContext): string {
  return ctx.t("shopStock.singlePrice", { price: formatNumber(price.amount, ctx), currency: price.currency });
}

function sourceText(label: string, short: ShortSource | null, ctx: BrowseContext): string {
  if (!short) return label;
  if (!("neighbor" in short)) return ctx.t(`detail.sourceShort.${short.key}`);
  const giver = ctx.all.find((entity) => entity.kind === "neighbor" && entity.name.eng === short.neighbor);
  return ctx.t(`detail.sourceShort.${short.key}`, { name: giver ? localize(giver.name, ctx.locale) : short.neighbor });
}

function itemFactText(item: Item, ctx: BrowseContext): string {
  const fact = ctx.itemFacts?.get(item.id);
  if (!fact) return "";
  if (fact.type === "source") return sourceText(fact.label, fact.short, ctx);
  const price = fact.price ? itemPriceText(fact.price, ctx) : "";
  const lead =
    fact.type === "box"
      ? ctx.t("browse.itemBox", { count: fact.count })
      : fact.type === "seed"
        ? ctx.t("browse.itemGrows", { crop: fact.crop })
        : fact.price.shop;
  return [lead, price].filter(Boolean).join(" · ");
}

const items: DirectoryDef<Item> = {
  segment: "items",
  facets: [
    {
      key: "category",
      label: "category",
      options: (ctx) =>
        ITEM_CATEGORIES.map((c) => ({ value: c, label: ctx.t(`itemCategory.${c}`) })),
      values: (i) => [i.category],
    },
  ],
  fields: [
    {
      key: "category",
      label: "category",
      value: (i, ctx) => tags(ctx.t(`itemCategory.${i.category}`)),
    },
    {
      key: "fact",
      label: "about",
      value: (i, ctx) => {
        const fact = itemFactText(i, ctx);
        return fact ? text(fact) : NONE;
      },
    },
    {
      key: "skins",
      label: "skins",
      value: (i, ctx) => {
        const count = ctx.toolSkins?.skinsOf.get(i.id)?.length ?? 0;
        return count > 0 ? text(ctx.t("browse.skinCount", { count })) : NONE;
      },
    },
    {
      key: "skinOf",
      label: "skinOf",
      value: (i, ctx) => {
        const base = ctx.toolSkins?.baseOf.get(i.id);
        const entity = base ? ctx.get({ kind: "item", id: base }) : undefined;
        return entity ? text(ctx.t("browse.skinOf", { name: localize(entity.name, ctx.locale) })) : NONE;
      },
    },
    {
      key: "price",
      label: "sellPrice",
      value: (i, ctx) =>
        i.sellPrice.value === null && UNSELLABLE_ITEMS.has(i.category) ? NONE : priceField(i.sellPrice, ctx),
    },
    {
      key: "buy",
      label: "buyPrice",
      value: (i, ctx) => {
        const price = ctx.shopPrices?.get(i.id);
        return price === undefined ? NONE : text(formatNumber(price, ctx), "price");
      },
    },
  ],
  sortValues: {
    price: (i) => i.sellPrice.value,
  },
  sorts: [
    { key: "price-desc", label: "sortPriceHigh", field: "price", dir: "desc" },
    { key: "price-asc", label: "sortPriceLow", field: "price", dir: "asc" },
  ],
  plate: [{ left: ["fact", "category"], wrap: true }, { left: ["skins", "skinOf"] }],
  preview: { tags: ["category"], facts: ["price", "buy"] },
  columns: [
    { field: "category", stack: true },
    { field: "buy", align: "right" },
    { field: "price", sortField: "price", align: "right" },
  ],
  keywords: (i, ctx) => [ctx.t(`itemCategory.${i.category}`)],
  variant: (i, ctx) => ctx.toolSkins?.baseOf.has(i.id) ?? false,
};

function recipeMaterials(recipe: Recipe, ctx: BrowseContext): BrowseValue {
  const dish = ctx.dishes?.get(recipe.id);
  if (dish) return dishNeeds(dish);
  const list = recipe.materials
    .map((m) => toLink(m.item, ctx, m.qty))
    .filter((l): l is BrowseLink => l !== null);
  return list.length > 0 ? { type: "links", links: list } : NONE;
}

function dishNeeds(dish: DishListing): BrowseValue {
  const needs = dish.needs.map((need) => ({
    qty: need.qty,
    parts: need.parts.map((part) => ({
      label: part.label,
      ...(part.href ? { href: part.href } : {}),
      ...(part.art ? { art: part.art } : {}),
    })),
  }));
  return needs.length > 0 ? { type: "needs", needs } : NONE;
}

export function dishUnlock(source: DishSource, ctx: Pick<BrowseContext, "t">): BrowseValue {
  if (source.level !== null) {
    return {
      type: "text",
      text: ctx.t("recipeFinder.chefLevel", { level: source.level }),
      href: `${CHEF_LEVELS_PATH}#${levelAnchor(source.level)}`,
    };
  }
  const other = source.obtained ?? source.secret;
  return other ? { type: "text", text: other, href: `${CHEF_LEVELS_PATH}#${levelAnchor(null)}` } : NONE;
}

function recipeUnlock(recipe: Recipe, ctx: BrowseContext): BrowseValue {
  const dish = ctx.dishes?.get(recipe.id);
  if (dish) return dishUnlock(dish.source, ctx);
  if (recipe.unlock.value !== null) return localizedField(recipe.unlock, ctx);
  const obtained = extraText(recipe.extra, "obtained from", ctx.locale);
  return obtained ? text(obtained) : NONE;
}

export function recipeIngredientOptions(
  ctx: BrowseContext,
  entities: readonly Recipe[],
): BrowseOption[] {
  const seen = new Map<string, BrowseOption & { uses: number }>();
  const note = (value: string, label: string) => {
    const known = seen.get(value);
    if (known) known.uses += 1;
    else seen.set(value, { value, label, uses: 1 });
  };
  for (const recipe of entities) {
    const dish = ctx.dishes?.get(recipe.id);
    if (dish) {
      for (const need of dish.needs) {
        for (const part of need.parts) note(part.facet, partLabel(part.label));
      }
      continue;
    }
    for (const { item } of recipe.materials) {
      const target = ctx.get(item);
      if (target) note(target.slug, localize(target.name, ctx.locale));
    }
  }
  const collator = new Intl.Collator(HTML_LANG[ctx.locale]);
  return [...seen.values()]
    .sort((a, b) => b.uses - a.uses || collator.compare(a.label, b.label))
    .map(({ value, label }) => ({ value, label }));
}

export function recipeIngredientValues(recipe: Recipe, ctx: BrowseContext): string[] {
  const dish = ctx.dishes?.get(recipe.id);
  if (dish) return [...new Set(dish.needs.flatMap((need) => need.parts.map((part) => part.facet)))];
  return recipe.materials.map((m) => ctx.get(m.item)?.slug).filter((s): s is string => Boolean(s));
}

function recipeQuantity(recipe: Recipe, ctx: BrowseContext): number {
  const dish = ctx.dishes?.get(recipe.id);
  if (dish) return dish.needs.reduce((sum, need) => sum + need.qty, 0);
  return recipe.materials.reduce((sum, m) => sum + m.qty, 0);
}

function recipeIngredientNames(recipe: Recipe, ctx: BrowseContext): string[] {
  const dish = ctx.dishes?.get(recipe.id);
  if (dish) return dish.needs.flatMap((need) => need.parts.map((part) => partLabel(part.label)));
  return recipe.materials.map((m) => localize(ctx.get(m.item)?.name, ctx.locale));
}

function recipeSet(recipe: Recipe, ctx: BrowseContext): string | null {
  const output = recipe.output ? ctx.get(recipe.output) : null;
  return output?.kind === "furniture" ? output.setTheme.value : null;
}

function recipeType(recipe: Recipe): "cooking" | "crafting" {
  return isDish(recipe) ? "cooking" : "crafting";
}

const recipes: DirectoryDef<Recipe> = {
  segment: "recipes",
  facets: [
    {
      key: "type",
      label: "type",
      options: (ctx) => [
        { value: "cooking", label: ctx.t("recipeType.cooking") },
        { value: "crafting", label: ctx.t("recipeType.crafting") },
      ],
      values: (recipe) => [recipeType(recipe)],
    },
    {
      key: "material",
      label: "madeWith",
      options: recipeIngredientOptions,
      values: recipeIngredientValues,
    },
    {
      key: "set",
      label: "set",
      options: (ctx, entities) =>
        unique(entities.map((r) => recipeSet(r, ctx)).filter((s): s is string => s !== null))
          .sort()
          .map((set) => ({ value: set, label: set })),
      values: (recipe, ctx) => {
        const set = recipeSet(recipe, ctx);
        return set ? [set] : [];
      },
    },
  ],
  fields: [
    {
      key: "set",
      label: "set",
      value: (recipe, ctx) => {
        const set = recipeSet(recipe, ctx);
        return set ? tags(set) : NONE;
      },
    },
    {
      key: "output",
      label: "crafts",
      value: (recipe, ctx) => {
        const link = recipe.output
          ? toLink(recipe.output, ctx, recipe.outputQty > 1 ? recipe.outputQty : undefined)
          : null;
        return link ? { type: "links", links: [link] } : NONE;
      },
    },
    { key: "materials", label: "madeWith", value: recipeMaterials },
    { key: "unlock", label: "unlock", value: recipeUnlock },
  ],
  sortValues: {
    materials: recipeQuantity,
  },
  sorts: [{ key: "materials", label: "sortMaterials", field: "materials", dir: "asc" }],
  plate: [{ left: ["materials"] }],
  preview: { tags: ["set"], facts: ["output", "materials", "unlock"] },
  columns: [
    { field: "output", stack: true },
    { field: "materials", sortField: "materials", stack: true },
    { field: "unlock", stack: true },
  ],
  keywords: (recipe, ctx) => [...recipeIngredientNames(recipe, ctx), recipeSet(recipe, ctx) ?? ""],
};

function onPlanetoid(planetoid: Planetoid, kind: "critter" | "forage", ctx: BrowseContext): Entity[] {
  return ctx.all
    .filter((e) => {
      if (e.kind !== kind) return false;
      const refs = e.kind === "critter" ? e.spawn.flatMap((rule) => rule.biomes) : e.locations;
      return refs.some((ref) => ref.id === planetoid.id);
    })
    .sort((a, b) => a.catalogNo - b.catalogNo);
}

function countOnPlanetoid(planetoid: Planetoid, kind: "critter" | "forage", ctx: BrowseContext) {
  return onPlanetoid(planetoid, kind, ctx).length;
}

const starsea: DirectoryDef<Planetoid> = {
  segment: "starsea",
  facets: [
    {
      key: "biome",
      label: "biome",
      options: biomeOptions,
      values: (p) => [p.biome],
    },
  ],
  fields: [
    {
      key: "biome",
      label: "biome",
      value: (p, ctx) => (p.biome === "unknown" ? NONE : tags(ctx.t(`biome.${p.biome}`))),
    },
    {
      key: "critters",
      label: "critters",
      value: (p, ctx) => text(formatNumber(countOnPlanetoid(p, "critter", ctx), ctx)),
    },
    {
      key: "forage",
      label: "forage",
      value: (p, ctx) => text(formatNumber(countOnPlanetoid(p, "forage", ctx), ctx)),
    },
    {
      key: "unlock",
      label: "unlock",
      value: (p, ctx) =>
        (p.extra ?? []).some((row) => row.label.eng === "Starting planet") ? NONE : localizedField(p.unlock, ctx),
    },
    {
      key: "critterList",
      label: "critters",
      value: (p, ctx) => links(onPlanetoid(p, "critter", ctx), ctx),
    },
    {
      key: "forageList",
      label: "forage",
      value: (p, ctx) => links(onPlanetoid(p, "forage", ctx), ctx),
    },
  ],
  sortValues: {
    critters: (p, ctx) => countOnPlanetoid(p, "critter", ctx),
  },
  sorts: [
    { key: "critters", label: "sortCritters", field: "critters", dir: "desc" },
    { key: "critters-asc", label: "sortCrittersFew", field: "critters", dir: "asc" },
  ],
  layout: "line",
  plate: [{ left: ["biome"] }],
  preview: { tags: ["biome"], facts: ["critters", "forage", "unlock"] },
  columns: [
    { field: "biome", stack: true },
    { field: "unlock", stack: true },
    { field: "critters", sortField: "critters", align: "right" },
    { field: "forage", align: "right" },
  ],
  stops: ["critterList", "forageList"],
  keywords: (p, ctx) => [ctx.t(`biome.${p.biome}`)],
};

const currencies: DirectoryDef<Currency> = {
  segment: "currencies",
  facets: [],
  fields: [
    {
      key: "where",
      label: "spentAt",
      value: (c, ctx) => {
        const row = c.extra?.find((detail) => detail.label.eng === SPENT_AT);
        if (!row) return NONE;
        const place = POOL_SPEND.test(row.value.eng ?? "") ? ctx.t("nav.starsea-call") : localize(row.value, ctx.locale);
        return text(place);
      },
    },
  ],
  sortValues: {},
  sorts: [],
  plate: [{ left: ["where"] }],
  namedFields: ["where"],
  preview: { tags: [], facts: ["where"] },
  columns: [{ field: "where", stack: true }],
};

const shops: DirectoryDef<Shop> = {
  segment: "shops",
  facets: [],
  fields: [
    {
      key: "keeper",
      label: "keeper",
      value: (shop, ctx) => (shop.keeper ? links([shop.keeper], ctx) : NONE),
    },
    { key: "currencies", label: "currencies", value: (shop, ctx) => links(shop.currencies, ctx) },
    {
      key: "stock",
      label: "stock",
      value: (shop, ctx) => {
        const summary = ctx.shopStock?.get(shop.id);
        if (!summary || summary.count === 0) return NONE;
        const number = new Intl.NumberFormat(HTML_LANG[ctx.locale]);
        const range = summary.ranges
          .map((each) =>
            each.min === each.max
              ? ctx.t("shopStock.singlePrice", { price: number.format(each.min), currency: each.currency })
              : ctx.t("shopStock.priceRange", {
                  min: number.format(each.min),
                  max: number.format(each.max),
                  currency: each.currency,
                }),
          )
          .join(", ");
        return text(`${ctx.t("shopStock.itemCount", { count: summary.count })}${range ? `, ${range}` : ""}`);
      },
    },
  ],
  sortValues: {},
  sorts: [],
  plate: [{ left: ["keeper"] }, { left: ["currencies"] }, { left: ["stock"] }],
  preview: { tags: [], facts: ["keeper", "currencies", "stock"] },
  columns: [
    { field: "keeper", stack: true },
    { field: "currencies", stack: true },
    { field: "stock", stack: true },
  ],
  keywords: (shop, ctx) =>
    [...(shop.keeper ? [shop.keeper] : []), ...shop.currencies].map((ref) =>
      localize(ctx.get(ref)?.name, ctx.locale),
    ),
};

const CATALOG_SPAN = 1_000_000;

const banners: DirectoryDef<Banner> = {
  segment: "starsea-call",
  facets: [
    {
      key: "status",
      label: "status",
      options: (ctx) =>
        BANNER_STATUSES.map((status) => ({ value: status, label: ctx.t(`bannerStatus.${status}`) })),
      values: (banner) => [banner.status],
    },
  ],
  fields: [
    {
      key: "status",
      label: "status",
      value: (banner, ctx) => tags(ctx.t(`bannerStatus.${banner.status}`)),
    },
    { key: "cost", label: "cost", value: (banner, ctx) => links(banner.currencies, ctx) },
  ],
  sortValues: {
    catalog: (banner) =>
      BANNER_STATUSES.indexOf(banner.status) * CATALOG_SPAN + banner.catalogNo,
  },
  sorts: [],
  plate: [{ left: ["cost"] }],
  preview: { tags: ["status"], facts: ["cost"] },
  columns: [
    { field: "status", stack: true },
    { field: "cost", stack: true },
  ],
  keywords: (banner, ctx) => [
    ctx.t(`bannerStatus.${banner.status}`),
    ...[...banner.currencies, ...banner.featured].map((ref) =>
      localize(ctx.get(ref)?.name, ctx.locale),
    ),
  ],
};

function setDirectory<E extends FurnitureSet | OutfitSet>(
  segment: "furniture-sets" | "outfit-sets",
): DirectoryDef<E> {
  return {
    segment,
    facets: [],
    fields: [
      {
        key: "count",
        label: "pieceCount",
        value: (set, ctx) => text(ctx.t("browse.pieceCount", { count: set.pieces.length })),
      },
      {
        key: "pieces",
        label: "pieceList",
        value: (set, ctx) => links(set.pieces, ctx),
      },
    ],
    sortValues: { pieces: (set) => set.pieces.length },
    sorts: [
      { key: "pieces", label: "sortPieces", field: "pieces", dir: "desc" },
      { key: "pieces-asc", label: "sortPiecesFew", field: "pieces", dir: "asc" },
    ],
    plate: [{ left: ["count"] }, { left: ["pieces"] }],
    preview: { tags: [], facts: ["count", "pieces"] },
    columns: [
      { field: "count", sortField: "pieces" },
      { field: "pieces", stack: true },
    ],
    keywords: (set, ctx) => set.pieces.map((ref) => localize(ctx.get(ref)?.name, ctx.locale)),
    art: (set, ctx) => {
      const icon = set.pieces.map((ref) => ctx.get(ref)?.icon).find(Boolean);
      return icon ? { ...artSource(set), icon } : artSource(set);
    },
  };
}

function isletHighlight(islet: Islet, ctx: BrowseContext): string {
  if (islet.neighbor) {
    const name = localize(ctx.get(islet.neighbor)?.name, ctx.meetLocale ?? ctx.locale);
    return name ? ctx.t("detail.islet.meet", { name }) : "";
  }
  const specialties = islet.specialties.flatMap((ref) => ctx.get(ref) ?? []);
  if (specialties.length > 0) {
    return namedSpecialties(specialties)
      .map((entity) => localize(entity.name, ctx.locale))
      .join(", ");
  }
  const creatures = islet.creatures.flatMap((ref) => ctx.get(ref) ?? []);
  if (creatures.length === 0) return "";
  const fish = creatures.every((creature) => creature.kind === "critter" && creature.category === "fish");
  return ctx.t(fish ? "detail.islet.fishCount" : "detail.islet.creatureCount", { count: creatures.length });
}

function isletOpeningText(islet: Islet, ctx: BrowseContext): string {
  const opening = isletOpening(islet.unlock.value);
  if (!opening) return "";
  return opening.type === "landings"
    ? ctx.t("detail.islet.openAfter", { count: opening.count })
    : localize(islet.unlock.value, ctx.locale);
}

function isletZoneText(islet: Islet, ctx: BrowseContext): BrowseValue {
  const zone = localize(ctx.isletZones?.zoneOf(islet), ctx.locale);
  return zone ? text(zone) : NONE;
}

const isletGroups: GroupDef<Islet> = {
  options: (ctx) => ctx.isletZones?.zones.map(({ id, title }) => ({ value: id, label: localize(title, ctx.locale) })) ?? [],
  value: (islet, ctx) => ctx.isletZones?.groupOf(islet) ?? "",
};

const islets: DirectoryDef<Islet> = {
  segment: "islets",
  groups: isletGroups,
  chests: tracksChests,
  defaultSort: { key: "catalog", field: "zone" },
  facets: [
    {
      key: "type",
      label: "type",
      options: (ctx) =>
        ISLET_TYPES.map((type) => ({ value: type, label: ctx.t(`isletType.${type}`) })),
      values: (islet) => [islet.type],
    },
    {
      key: "galaxy",
      label: "galaxy",
      options: (ctx) => GALAXIES.map((g) => ({ value: g, label: ctx.t(`galaxy.${g}`) })),
      values: (islet) => [islet.galaxy ?? UNKNOWN],
    },
  ],
  fields: [
    {
      key: "type",
      label: "type",
      value: (islet, ctx) => tags(ctx.t(`isletType.${islet.type}`)),
    },
    {
      key: "galaxy",
      label: "galaxy",
      value: (islet, ctx) => (islet.galaxy ? tags(ctx.t(`galaxy.${islet.galaxy}`)) : NONE),
    },
    { key: "zone", label: "zone", value: isletZoneText },
    {
      key: "encounterZone",
      label: "zone",
      value: (islet, ctx) => (islet.type === "encounter" ? isletZoneText(islet, ctx) : NONE),
    },
    { key: "unlock", label: "unlock", value: (islet, ctx) => localizedField(islet.unlock, ctx) },
    {
      key: "highlight",
      label: "find",
      value: (islet, ctx) => {
        const highlight = isletHighlight(islet, ctx);
        return highlight ? text(highlight) : NONE;
      },
    },
    {
      key: "opens",
      label: "unlock",
      value: (islet, ctx) => {
        const opening = isletOpeningText(islet, ctx);
        return opening ? text(opening) : NONE;
      },
    },
    {
      key: "critters",
      label: "critters",
      value: (islet, ctx) => text(formatNumber(islet.creatures.length, ctx)),
    },
  ],
  sortValues: {
    critters: (islet) => islet.creatures.length,
    zone: rankedBy(isletGroups),
  },
  sorts: [{ key: "critters", label: "sortCritters", field: "critters", dir: "desc" }],
  plate: [{ left: ["highlight"], wrap: true }, { left: ["encounterZone"], wrap: true }, { left: ["opens"] }],
  preview: { tags: ["type", "galaxy"], facts: ["zone", "critters", "unlock"] },
  columns: [
    { field: "zone", stack: true },
    { field: "type", stack: true },
    { field: "galaxy", stack: true, nowrap: true },
    { field: "unlock", stack: true },
    { field: "critters", sortField: "critters", align: "right" },
  ],
  keywords: (islet, ctx) => [
    ctx.t(`isletType.${islet.type}`),
    ...(islet.galaxy ? [ctx.t(`galaxy.${islet.galaxy}`)] : []),
    ...[
      ...islet.creatures,
      ...islet.specialties,
      ...(islet.neighbor ? [islet.neighbor] : []),
    ].map((ref) => localize(ctx.get(ref)?.name, ctx.locale)),
  ],
};

export interface DirectoryEntities {
  neighbors: Neighbor;
  gallery: OmnidexEntity;
  furniture: Furniture;
  clothing: Clothing;
  recipes: Recipe;
  starsea: Planetoid;
  currencies: Currency;
  shops: Shop;
  "starsea-call": Banner;
  "furniture-sets": FurnitureSet;
  "outfit-sets": OutfitSet;
  items: Item;
  islets: Islet;
  npcs: Neighbor;
}

export const DIRECTORIES: { [S in RouteSegment]: DirectoryDef<DirectoryEntities[S]> } = {
  neighbors,
  npcs,
  gallery,
  furniture,
  clothing,
  recipes,
  starsea,
  currencies,
  shops,
  "starsea-call": banners,
  "furniture-sets": {
    ...setDirectory<FurnitureSet>("furniture-sets"),
    layout: "scenes",
    scene: (set) => set.scene,
    pieceIds: (set) => set.pieces.map((piece) => piece.id),
  },
  "outfit-sets": setDirectory<OutfitSet>("outfit-sets"),
  items,
  islets,
};

function normalize(value: string): string {
  return value.normalize("NFKD").toLowerCase().trim();
}

export function buildBrowseData<E extends Entity>(
  def: DirectoryDef<E>,
  entities: readonly E[],
  ctx: BrowseContext,
): BrowseData {
  const label = (key: BrowseLabelKey) => ctx.t(`browse.labels.${key}`);
  const items: BrowseItem[] = entities.map((entity) => {
    const name = localize(entity.name, ctx.locale);
    const description = localize(entity.description, ctx.locale);
    const sort: BrowseItem["sort"] = { catalog: entity.catalogNo, name };
    const hours = def.hours?.(entity) ?? null;
    const scene = def.scene?.(entity);
    const tab = def.groups?.value(entity, ctx);
    for (const [field, read] of Object.entries(def.sortValues)) sort[field] = read(entity, ctx);
    return {
      id: entity.id,
      kind: entity.kind,
      slug: entity.slug,
      href: entityHref(entity, ctx.hasFurniture),
      name,
      description,
      art: def.art?.(entity, ctx) ?? artSource(entity),
      catalogNo: entity.catalogNo,
      ...(def.rarity ? { rarity: def.rarity(entity) } : {}),
      ...(hours ? { hours } : {}),
      ...(def.variant?.(entity, ctx) ? { variant: true } : {}),
      ...(scene ? { scene } : {}),
      ...(tab ? { tab } : {}),
      ...(def.pieceIds ? { pieceIds: def.pieceIds(entity) } : {}),
      ...(def.chests?.(entity) ? { chests: true } : {}),
      search: normalize(
        [...Object.values(entity.name), description, ...(def.keywords?.(entity, ctx) ?? [])].join(" "),
      ),
      facets: Object.fromEntries(def.facets.map((f) => [f.key, f.values(entity, ctx)])),
      sort,
      fields: Object.fromEntries(def.fields.map((f) => [f.key, f.value(entity, ctx)])),
    };
  });

  const groups = def.groups?.options(ctx) ?? [];
  const facets = def.facets
    .map((facet) => {
      const used = new Set(items.flatMap((item) => item.facets[facet.key] ?? []));
      const options = facet.options(ctx, entities).filter((o) => used.has(o.value));
      if (used.has(UNKNOWN) && !options.some((o) => o.value === UNKNOWN)) {
        options.push({ value: UNKNOWN, label: ctx.t("common.unknown") });
      }
      return { key: facet.key, label: label(facet.label), options, ...(facet.bar ? { bar: true } : {}) };
    })
    .filter((facet) => facet.options.length > 1);

  const config: BrowseConfig = {
    segment: def.segment,
    noun: ctx.t(`browse.directories.${def.segment}.noun`),
    searchPlaceholder: ctx.t(`browse.directories.${def.segment}.searchPlaceholder`),
    facets,
    primary: def.primary ?? def.facets.slice(0, 2).map((facet) => facet.key),
    sorts: [
      def.defaultSort
        ? {
            key: def.defaultSort.key,
            field: def.defaultSort.field,
            label: label(def.defaultSort.label ?? "sortCatalog"),
            dir: "asc" as const,
          }
        : { key: "catalog", label: label("sortCatalog"), field: "catalog", dir: "asc" as const },
      { key: "name", label: label("sortName"), field: "name", dir: "asc" },
      { key: "name-desc", label: label("sortNameDesc"), field: "name", dir: "desc" },
      ...def.sorts.map((sort) => ({ ...sort, label: label(sort.label) })),
    ],
    labels: Object.fromEntries(def.fields.map((f) => [f.key, label(f.label)])),
    layout: def.layout ?? "plates",
    plate: def.plate,
    ...(def.namedFields ? { namedFields: def.namedFields } : {}),
    preview: def.preview,
    columns: def.columns,
    ...(def.stops ? { stops: def.stops } : {}),
    ...(def.bar ? { bar: def.bar(ctx) } : {}),
    ...(groups.length > 0 && items.every((item) => item.tab) ? { groups } : {}),
    ...(def.numbered ? { numbered: true } : {}),
    ...(def.chests ? { chests: true } : {}),
    ...(items.some((item) => item.hours) ? { hourFilter: true } : {}),
  };

  return { config, items };
}
