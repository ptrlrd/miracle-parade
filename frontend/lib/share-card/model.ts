import type { DrawnName } from "@/app/components/icons/drawn";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { isCrop } from "@/lib/crops";
import { localize } from "@/lib/localize";
import type { ShopListing } from "@/lib/shop-listing";
import { fullIcon } from "@/lib/site";
import type {
  Entity,
  EntityRef,
  ExtraDetail,
  HourRange,
  Recipe,
  Season,
} from "@/types/game-data";

export type CardTone =
  | "neighbors"
  | "gallery"
  | "furniture"
  | "clothing"
  | "recipes"
  | "starsea"
  | "currencies"
  | "shops"
  | "items"
  | "guides"
  | "tools"
  | "home";

export interface CardPicture {
  src: string;
  label: string;
}

export interface CardFact {
  label: string;
  value: string;
  pictures?: CardPicture[];
  stars?: number;
}

export type CardArt =
  | { kind: "picture"; src: string }
  | { kind: "drawn"; name: DrawnName }
  | { kind: "pictures"; pictures: CardPicture[] }
  | { kind: "logo" };

export interface CardModel {
  tone: CardTone;
  eyebrow: string;
  title: string;
  art: CardArt;
  facts: CardFact[];
  summary?: string;
}

export type Translate = (key: string, values?: Record<string, string | number>) => string;

export interface CardContext {
  locale: Locale;
  t: Translate;
  number: (value: number) => string;
  date: (month: number, day: number) => string;
  resolved: ReadonlyMap<string, Entity>;
  listings?: readonly ShopListing[];
}

export const MAX_FACTS = 3;
export const MAX_PICTURES = 4;
const SUMMARY_ROOM = 170;
const VALUE_ROOM = 64;
const ALL_SEASONS = 4;
const ALL_WEATHER = 3;

export const KIND_TONE: Record<Entity["kind"], CardTone> = {
  neighbor: "neighbors",
  critter: "gallery",
  crop: "gallery",
  forage: "gallery",
  furniture: "furniture",
  "furniture-set": "furniture",
  clothing: "clothing",
  "outfit-set": "clothing",
  recipe: "recipes",
  planetoid: "starsea",
  islet: "starsea",
  banner: "starsea",
  currency: "currencies",
  shop: "shops",
  item: "items",
};

const KIND_DRAWN: Record<Entity["kind"], DrawnName> = {
  neighbor: "heart",
  critter: "fish",
  crop: "sprout",
  forage: "tree",
  furniture: "cottage",
  "furniture-set": "cottage",
  clothing: "mannequin",
  "outfit-set": "mannequin",
  recipe: "pot",
  planetoid: "planet",
  islet: "boat",
  banner: "wish",
  currency: "coins",
  shop: "coins",
  item: "gift",
};

const SOURCE_LABELS = ["Obtained from", "How to get"];
const ROLE_LABEL = "Role";
const ALSO_LIKES_LABEL = "Also likes";
const DISH_TYPE_LABEL = "Dish type";

export function shorten(text: string, room: number): string {
  const flat = text.replace(/\s+/g, " ").trim();
  if ([...flat].length <= room) return flat;
  const cut = [...flat].slice(0, room).join("");
  const word = cut.lastIndexOf(" ");
  const kept = word > room * 0.6 ? cut.slice(0, word) : cut.slice(0, room - 1);
  return `${kept.replace(/[\s,;:·、，-]+$/, "")}…`;
}

export function joinList(locale: Locale, items: string[]): string {
  return new Intl.ListFormat(HTML_LANG[locale], { type: "conjunction" }).format(items);
}

export function pictureOf(icon: string | undefined, label: string): CardPicture | null {
  const src = cardPictureUrl(icon);
  return src ? { src, label } : null;
}

export function cardPictureUrl(icon: string | undefined): string | null {
  if (!icon) return null;
  const full = fullIcon(icon);
  if (full) return full;
  return /^https:\/\/.+\.(?:png|jpe?g)$/i.test(icon) ? icon : null;
}

function extraRow(entity: Entity, labels: string[]): ExtraDetail | undefined {
  return entity.extra?.find((row) => labels.includes(row.label.eng ?? ""));
}

function extraFact(entity: Entity, labels: string[], locale: Locale): CardFact | null {
  const row = extraRow(entity, labels);
  const value = row ? localize(row.value, locale) : "";
  return row && value ? { label: localize(row.label, locale), value: shorten(value, VALUE_ROOM) } : null;
}

function money(ctx: CardContext, value: number | null | undefined): string {
  return value === null || value === undefined ? "" : `${ctx.number(value)} ${ctx.t("profit.dough")}`;
}

function priceFact(ctx: CardContext, label: string, value: number | null | undefined): CardFact | null {
  const shown = money(ctx, value);
  return shown ? { label, value: shown } : null;
}

const SHOWN_LISTINGS = 2;

function shopFact(ctx: CardContext): CardFact | null {
  const lines = (ctx.listings ?? []).slice(0, SHOWN_LISTINGS).map((listing) => {
    const line = ctx.t("detail.shopListing", {
      price: ctx.number(listing.price),
      currency: listing.currency,
      shop: listing.shop,
    });
    return listing.temporary ? `${line} ${ctx.t("detail.shopListingLimited")}` : line;
  });
  return lines.length > 0 ? { label: ctx.t("detail.buyPrice"), value: shorten(lines.join(" · "), VALUE_ROOM) } : null;
}

const hh = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

export function hoursText(hours: HourRange[] | undefined, allDay: string): string {
  if (!hours || hours.length === 0) return allDay;
  return hours.map(([start, end]) => `${hh(start)}–${hh(end)}`).join(", ");
}

function seasonsText(ctx: CardContext, seasons: Season[] | undefined): string {
  if (!seasons || seasons.length === 0 || seasons.length >= ALL_SEASONS) return ctx.t("common.anySeason");
  return joinList(ctx.locale, seasons.map((season) => ctx.t(`season.${season}`)));
}

function refPictures(ctx: CardContext, refs: readonly EntityRef[]): CardPicture[] {
  return refs
    .map((ref) => ctx.resolved.get(ref.id))
    .flatMap((entity) => {
      if (!entity) return [];
      const picture = pictureOf(entity.icon, localize(entity.name, ctx.locale));
      return picture ? [picture] : [];
    })
    .slice(0, MAX_PICTURES);
}

function refNames(ctx: CardContext, refs: readonly EntityRef[]): string[] {
  return [
    ...new Set(
      refs.flatMap((ref) => {
        const entity = ctx.resolved.get(ref.id);
        const name = entity ? localize(entity.name, ctx.locale) : "";
        return name ? [name] : [];
      }),
    ),
  ];
}

function picturesFact(ctx: CardContext, label: string, refs: readonly EntityRef[]): CardFact | null {
  const names = refNames(ctx, refs);
  if (names.length === 0) return null;
  const pictures = refPictures(ctx, refs);
  return {
    label,
    value: shorten(joinList(ctx.locale, names.slice(0, MAX_PICTURES)), VALUE_ROOM),
    ...(pictures.length > 0 ? { pictures } : {}),
  };
}

export function refsToResolve(entity: Entity): EntityRef[] {
  switch (entity.kind) {
    case "neighbor":
      return entity.lovedGifts.slice(0, MAX_PICTURES);
    case "critter":
      return entity.spawn.flatMap((rule) => rule.biomes);
    case "forage":
      return entity.locations;
    case "recipe":
      return [
        ...entity.materials.slice(0, MAX_PICTURES).map((material) => material.item),
        ...(entity.output ? [entity.output] : []),
      ];
    case "furniture-set":
    case "outfit-set":
      return entity.pieces.slice(0, MAX_PICTURES);
    case "banner":
      return entity.featured.slice(0, MAX_PICTURES);
    case "shop":
      return entity.keeper ? [entity.keeper] : [];
    case "islet":
      return [...entity.creatures, ...entity.specialties].slice(0, MAX_PICTURES);
    default:
      return [];
  }
}

export function isDishRecipe(entity: Recipe): boolean {
  return entity.materials.length === 0 && Boolean(entity.dish || extraRow(entity, ["Ingredients"]));
}

function dishFacts(entity: Recipe, ctx: CardContext): CardFact[] {
  const { t, locale } = ctx;
  const dish = entity.dish;
  const slots = dish?.slots ?? [];
  const pictures = slots.flatMap((slot) => {
    const fit = slot.options.flatMap((option) => option.fits).find((entry) => entry.icon);
    const picture = fit ? pictureOf(fit.icon, localize(slot.label, locale)) : null;
    return picture ? [picture] : [];
  });
  const ingredients =
    slots.length > 0
      ? joinList(locale, slots.map((slot) => localize(slot.label, locale)).filter(Boolean))
      : localize(extraRow(entity, ["Ingredients"])?.value, locale);
  const cookware = localize(dish?.cookware, locale);
  const source = dish?.source;
  const learned = source?.type === "chef" ? t("shareCard.chefLevel", { level: source.chefLevel }) : "";
  const station = [cookware, learned].filter(Boolean).join(" · ");
  const range = dish?.sellPriceRange;
  const price =
    range && range.min !== null
      ? range.max === null || range.max === range.min
        ? money(ctx, range.min)
        : t("shareCard.priceRange", {
            min: ctx.number(range.min),
            max: ctx.number(range.max),
            currency: t("profit.dough"),
          })
      : "";
  return [
    ingredients
      ? {
          label: t("shareCard.ingredients"),
          value: shorten(ingredients, VALUE_ROOM),
          ...(pictures.length > 0 ? { pictures: pictures.slice(0, MAX_PICTURES) } : {}),
        }
      : null,
    station ? { label: t("detail.cookedIn"), value: shorten(station, VALUE_ROOM) } : null,
    price ? { label: t("detail.sellPrice"), value: price } : null,
  ].filter((fact): fact is CardFact => fact !== null);
}

function craftFacts(entity: Recipe, ctx: CardContext): CardFact[] {
  const { t, locale } = ctx;
  const parts = entity.materials.flatMap((material) => {
    const item = ctx.resolved.get(material.item.id);
    return item ? [{ item, qty: material.qty }] : [];
  });
  const pictures = parts
    .slice(0, MAX_PICTURES)
    .flatMap(({ item, qty }) => {
      const picture = pictureOf(item.icon, `${qty} × ${localize(item.name, locale)}`);
      return picture ? [picture] : [];
    });
  const output = entity.output ? ctx.resolved.get(entity.output.id) : undefined;
  return [
    parts.length > 0
      ? {
          label: t("detail.materialCount"),
          value: shorten(
            parts.map(({ item, qty }) => `${qty} × ${localize(item.name, locale)}`).join(", "),
            VALUE_ROOM,
          ),
          ...(pictures.length > 0 ? { pictures } : {}),
        }
      : null,
    output ? { label: t("detail.makes"), value: localize(output.name, locale) } : null,
    extraFact(entity, SOURCE_LABELS, locale),
  ].filter((fact): fact is CardFact => fact !== null);
}

function factsFor(entity: Entity, ctx: CardContext): CardFact[] {
  const { t, locale } = ctx;
  const facts: (CardFact | null)[] = (() => {
    switch (entity.kind) {
      case "neighbor": {
        const birthday = entity.birthday.value;
        return [
          birthday ? { label: t("detail.birthday"), value: ctx.date(birthday.month, birthday.day) } : null,
          picturesFact(ctx, t("detail.loves"), entity.lovedGifts),
          extraFact(entity, [ROLE_LABEL], locale),
          extraFact(entity, [ALSO_LIKES_LABEL], locale),
        ];
      }
      case "critter": {
        const rule = entity.spawn[0];
        const places = refNames(ctx, entity.spawn.flatMap((spawn) => spawn.biomes));
        const weather =
          rule?.weather && rule.weather.length > 0 && rule.weather.length < ALL_WEATHER
            ? ` · ${rule.weather.map((kind) => t(`weather.${kind}`)).join(", ")}`
            : "";
        const rarity = entity.rarity.value;
        const sells = money(ctx, entity.sellPrice.value);
        return [
          places.length > 0 ? { label: t("detail.where"), value: shorten(joinList(locale, places), VALUE_ROOM) } : null,
          rule
            ? {
                label: t("shareCard.when"),
                value: shorten(
                  `${seasonsText(ctx, rule.seasons)} · ${hoursText(rule.hours, t("common.allDay"))}${weather}`,
                  VALUE_ROOM,
                ),
              }
            : null,
          sells || rarity
            ? { label: t("detail.sellPrice"), value: sells || t("common.unknown"), ...(rarity ? { stars: rarity } : {}) }
            : null,
        ];
      }
      case "crop":
        return [
          { label: t("detail.growIn"), value: seasonsText(ctx, entity.seasons) },
          entity.growthDays.value
            ? { label: t("detail.growthTime"), value: t("browse.growthDays", { days: entity.growthDays.value }) }
            : null,
          priceFact(ctx, t("detail.sellPrice"), entity.sellPrice.value),
        ];
      case "forage": {
        const places = refNames(ctx, entity.locations);
        return [
          places.length > 0 ? { label: t("detail.where"), value: shorten(joinList(locale, places), VALUE_ROOM) } : null,
          extraFact(entity, SOURCE_LABELS, locale),
          priceFact(ctx, t("detail.sellPrice"), entity.sellPrice.value),
        ];
      }
      case "furniture":
        return [
          extraFact(entity, SOURCE_LABELS, locale),
          shopFact(ctx),
          entity.setTheme.value ? { label: t("detail.set"), value: entity.setTheme.value } : null,
          priceFact(ctx, t("detail.sellPrice"), entity.sellPrice.value),
        ];
      case "clothing":
        return [
          extraFact(entity, SOURCE_LABELS, locale),
          priceFact(ctx, t("detail.sellPrice"), entity.sellPrice.value),
        ];
      case "item":
        return [
          extraFact(entity, SOURCE_LABELS, locale),
          shopFact(ctx),
          priceFact(ctx, t("detail.sellPrice"), entity.sellPrice.value),
        ];
      case "recipe":
        return isDishRecipe(entity) ? dishFacts(entity, ctx) : craftFacts(entity, ctx);
      case "furniture-set":
      case "outfit-set":
        return [
          {
            ...(picturesFact(ctx, t("detail.pieces"), entity.pieces) ?? { label: t("detail.pieces"), value: "" }),
            value: t("browse.pieceCount", { count: entity.pieces.length }),
          },
        ];
      case "banner":
        return [picturesFact(ctx, t("detail.featured"), entity.featured)];
      case "shop":
        return entity.keeper ? [picturesFact(ctx, t("detail.keeper"), [entity.keeper])] : [];
      case "islet":
        return [picturesFact(ctx, t("detail.livesTitle"), [...entity.creatures, ...entity.specialties])];
      case "planetoid":
        return [entity.biome !== "unknown" ? { label: t("detail.biome"), value: t(`biome.${entity.biome}`) } : null];
      default:
        return [];
    }
  })();
  return facts.filter((fact): fact is CardFact => fact !== null && fact.value !== "").slice(0, MAX_FACTS);
}

function eyebrowFor(entity: Entity, ctx: CardContext): string {
  const { t, locale } = ctx;
  switch (entity.kind) {
    case "neighbor":
      return entity.role === "npc" ? t("detail.npc") : t("kinds.neighbor");
    case "critter":
      return t(`critterCategory.${entity.category}`);
    case "furniture":
      return t(`furnitureCategory.${entity.category}`);
    case "clothing":
      return t(`clothingCategory.${entity.category}`);
    case "item":
      return t(`itemCategory.${entity.category}`);
    case "recipe": {
      const type = localize(extraRow(entity, [DISH_TYPE_LABEL])?.value, locale);
      return type ? shorten(type.split("·")[0], 28) : t("kinds.recipe");
    }
    default:
      return t(`kinds.${isCrop(entity) ? "crop" : entity.kind}`);
  }
}

function withoutPictures(fact: CardFact): CardFact {
  return { label: fact.label, value: fact.value, ...(fact.stars ? { stars: fact.stars } : {}) };
}

function artFor(picture: string | null, facts: CardFact[], kind: Entity["kind"]): CardArt {
  if (picture) return { kind: "picture", src: picture };
  const pictures = facts.flatMap((fact) => fact.pictures ?? []);
  return pictures.length > 0 ? { kind: "pictures", pictures } : { kind: "drawn", name: KIND_DRAWN[kind] };
}

export function entityCard(entity: Entity, ctx: CardContext): CardModel {
  const name = localize(entity.name, ctx.locale);
  const picture = cardPictureUrl(entity.icon);
  const listed = factsFor(entity, ctx);
  const art = artFor(picture, listed, entity.kind);
  const facts = art.kind === "pictures" ? listed.map((fact) => withoutPictures(fact)) : listed;
  const written = localize(entity.description, ctx.locale);
  return {
    tone: KIND_TONE[entity.kind],
    eyebrow: eyebrowFor(entity, ctx),
    title: name,
    art,
    facts,
    ...(facts.length < 2 && written ? { summary: shorten(written, SUMMARY_ROOM) } : {}),
  };
}

export function textCard(
  page: { tone: CardTone; eyebrow: string; title: string; summary: string; art: CardArt },
): CardModel {
  return {
    tone: page.tone,
    eyebrow: page.eyebrow,
    title: page.title,
    art: page.art,
    facts: [],
    ...(page.summary ? { summary: shorten(page.summary, SUMMARY_ROOM) } : {}),
  };
}

export function cardText(model: CardModel): string {
  return [
    model.eyebrow,
    model.title,
    model.summary ?? "",
    ...model.facts.flatMap((fact) => [fact.label, fact.value, ...(fact.pictures ?? []).map((p) => p.label)]),
    ...(model.art.kind === "pictures" ? model.art.pictures.map((p) => p.label) : []),
  ].join("");
}
