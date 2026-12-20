import { Fragment, type ReactNode } from "react";
import {
  getDataMentions,
  getDataTable,
  getModelIndex,
  type DataMention,
} from "@/lib/data-tables";
import { DataSectionTable } from "@/app/components/data/DataSectionTable";
import { DataParts, isOneRow, OneRowFacts, type DataPartContext } from "@/app/components/entity/data-sections";
import { omnidexTabForType } from "@/lib/omnidex-tabs";
import { rowRefs, shownTable } from "@/lib/data-view";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { getSiteFormatter } from "@/i18n/server-format";
import type { Messages } from "@/i18n/messages";
import { UsedInBlueprints } from "@/app/components/blueprints/UsedInBlueprints";
import { BiggestCatch } from "@/app/components/entity/BiggestCatch";
import { BannerArt } from "@/app/components/ui/BannerArt";
import { SetTryOn } from "./SetTryOn";
import { Shelf } from "./Shelf";
import { FoundCount, FoundToggle } from "@/app/components/found";
import { MyPlanetToggle } from "@/app/components/planet/MyPlanetToggle";
import { FieldValue, InEnglish, LeafHeading, Markdown, Rarity, SECTION_CLASS, Tag, UnknownSlip, type LeafTone } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import { artSource } from "@/lib/placeholder-art";
import { entityPart, FactStrip, Formula, LovesRow, type Fact, type FormulaPart } from "./lead-blocks";
import { getBacklinks, getEntity, getGuide, listEntities, refOf, resolveRef, resolveRefs, resolveRefsInOrder } from "@/lib/api";
import type { BacklinkRelation } from "@/lib/api";
import { DEFAULT_LOCALE, HTML_LANG, type Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { splitSections } from "@/lib/markdown";
import { bannerParts } from "@/lib/banner-tables";
import { scheduleEnd } from "@/lib/banners";
import { isletsWithoutRow, rowsWithoutPage, zoneCell, zoneSection } from "@/lib/islets";
import { BOND_QUESTS_ANCHOR } from "@/lib/item-finder";
import { entityHref, entitySegment, inSegment, KIND_SEGMENT, UNFOUND_SEGMENTS } from "@/lib/entity-links";
import { classHref, creatureClassName, groupByClass, ingredientClasses } from "@/lib/creature-class";
import { rarityTier } from "@/lib/rarity";
const COOKING_TABLE = "cooking";
import { inEnglish, localize } from "@/lib/localize";
import { parseStarPrices, STAR_PRICES } from "@/lib/profit";
import { DOUGH_ICON } from "@/lib/site";
import { setPage, setTotals } from "@/lib/sets";
import { listingsFromMentions, type ShopListing } from "@/lib/shop-listing";
import { clothingNumber, studioHref } from "@/lib/character";
import { withSetIcon } from "@/lib/set-art";
import { shelfTitle, shopShelves } from "@/lib/shop-stock";
import { ENTITY_KINDS, WEATHERS } from "@/types/game-data";
import type {
  CritterCategory,
  DishDetails,
  Entity,
  Field,
  HourRange,
  Planetoid,
  Recipe,
  RecipeMaterial,
  Season,
  Weather,
} from "@/types/game-data";
import {
  ArticleTabs,
  Contents,
  Crumbs,
  EntityLink,
  EntityLinks,
  HourStrip,
  Infobox,
  SetCollage,
  LocalizedField,
  Note,
  PrevNext,
  RelRow,
  SeasonChips,
  SeasonWords,
  TimeWords,
  UnknownNote,
  WeatherChips,
  WeatherWords,
  hourRange,
  joinList,
  useClassedTypeLabel,
  type InfoGroup,
  type InfoRow,
} from "./sections";
import { isDish, shopOffer } from "./metadata";
import { DishIngredients, DishLinks } from "./dish";
import { dishSentences } from "./dish-data";
import { CRAFT_SECTION_ID, isInspoCard } from "@/lib/inspo";
import { detailStrings } from "./strings";
import { EntityNumbers } from "./EntityNumbers";
import { SharePage } from "@/app/components/share/SharePage";

interface Materials {
  items: Entity[];
  qty: Record<string, number>;
}

async function resolveMaterials(list: readonly RecipeMaterial[]): Promise<Materials> {
  const resolved = await resolveRefsInOrder(list.map((m) => m.item));
  const items: Entity[] = [];
  const qty: Record<string, number> = {};
  list.forEach((material, index) => {
    const item = resolved[index];
    if (!item) return;
    items.push(item);
    qty[item.id] = material.qty;
  });
  return { items, qty };
}

async function getSiblings(entity: Entity): Promise<{ prev: Entity | null; next: Entity | null }> {
  const segment = entitySegment(entity);
  const all: Entity[] = (await listEntities(entity.kind)).filter((other) => inSegment(segment, other));
  const index = all.findIndex((e) => e.id === entity.id);
  if (index < 0) return { prev: null, next: null };
  return { prev: all[index - 1] ?? null, next: all[index + 1] ?? null };
}

interface SpawnAnswer {
  planetoids: Planetoid[];
  seasons?: readonly Season[];
  hours?: readonly HourRange[];
  weather?: readonly Weather[];
}

interface Group {
  key: string;
  title: string;
  entities: Entity[];
}

interface Section {
  id: string;
  title: string;
  heading?: ReactNode;
  tone: LeafTone;
  body: ReactNode;
}

const STARTING_PLANET_ROW = "Starting planet";
const isStartingPlanet = (entity: Entity) =>
  (entity.extra ?? []).some((row) => row.label.eng === STARTING_PLANET_ROW);
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const EXTRA_LABEL = {
  Role: "role",
  Kind: "kind",
  "Shop price": "shopPrice",
  Recipe: "recipe",
  "Dropped by": "droppedBy",
  "Shaking drops": "shakingDrops",
  "Found as": "foundAs",
  "Where you get it": "earnedFrom",
  "Where you spend it": "spentOn",
  "Default unlocked": "unlockedFromStart",
} as const;
type ExtraLabel = (typeof EXTRA_LABEL)[keyof typeof EXTRA_LABEL];
const extraLabel = (english: string | undefined): ExtraLabel | undefined =>
  english && english in EXTRA_LABEL ? EXTRA_LABEL[english as keyof typeof EXTRA_LABEL] : undefined;
const withoutOwnLabel = (value: string, label: string) =>
  label ? value.replace(new RegExp(`^${escapeRegExp(label)}\\s*[:：]\\s*`, "u"), "") : value;
const isUnknown = (...fields: Field<unknown>[]) => fields.some((field) => field.value === null);
const known = <T,>(field: Field<unknown>, row: T): T[] => (field.value === null ? [] : [row]);
const OBTAINED_ROW = "Obtained from";
const HOW_TO_GET_ROW = "How to get";
const SET_ROW = "Set";
const DEFAULT_UNLOCKED_ROW = "Default unlocked";
const TERRAIN_ROW = "Terrain";
const FRUIT_ROW = "Signature fruit";
const SPENT_ROW = "Where you spend it";
const POOL_TABLE = "starsea-call-pools";

type Offer = ReturnType<typeof shopOffer> & { page: Entity | null };
const COOKED_IN_ROW = "Cooked in";
const SHOP_TABLE = "shops";
const PRONOUN_FREE: ReadonlySet<Locale> = new Set(["jpn"]);
const INGREDIENTS_ROW = "Ingredients";
const SOURCE_ROWS: ReadonlySet<string> = new Set(["Grown from", "Picked from", "Obtained from", "How to get"]);
const INHERITED_ROWS: ReadonlySet<string> = new Set(["Grown from", "Seed price"]);

function inheritsFrom(entity: Entity): string | null {
  if (entity.kind !== "forage" || !entity.countsAs?.length) return null;
  if ((entity.extra ?? []).some((row) => SOURCE_ROWS.has(row.label.eng ?? ""))) return null;
  const family = entity.countsAs[0].key;
  return family === entity.slug ? null : family;
}

function Value<T>({ field, children }: { field: Field<T>; children?: (value: T) => ReactNode }) {
  return (
    <FieldValue field={field} addAffordance={false}>
      {children}
    </FieldValue>
  );
}

function Dough({ amount }: { amount: string }) {
  return (
    <span className="inline-flex items-center gap-1 tabular-nums">
      {amount}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={DOUGH_ICON} alt="" loading="lazy" decoding="async" className="size-4 flex-none" />
    </span>
  );
}

function StarPriceList({ prices }: { prices: { stars: number; label: string; amount: string }[] }) {
  return (
    <ul className="grid gap-0.5">
      {prices.map((price) => (
        <li key={price.stars} className="flex items-center gap-1.5">
          <span role="img" aria-label={price.label} className="w-[3.25em] flex-none text-left text-muted">
            {"★".repeat(price.stars)}
          </span>
          <Dough amount={price.amount} />
        </li>
      ))}
    </ul>
  );
}

function Price({ field }: { field: Field<number> }) {
  return <Value field={field} />;
}

function SellPrice({ field }: { field: Field<number> }) {
  const format = useSiteFormatter();
  return <Value field={field}>{(value) => <Dough amount={format.number(value)} />}</Value>;
}

function dishPriceRows(
  dish: DishDetails | null,
  label: string,
  top: (values: { low: string; high: string; bonus: number }) => string,
  number: (value: number) => string,
): { label: string; value: ReactNode }[] {
  const range = dish?.sellPriceRange;
  if (!range || range.min === null || range.max === null) return [];
  const amount = range.min === range.max ? number(range.min) : `${number(range.min)}–${number(range.max)}`;
  const bonus = dish?.sellPriceBonus ?? 0;
  const raised = (value: number) => number(Math.floor((value * (100 + bonus)) / 100));
  return [
    {
      label,
      value: (
        <>
          <Dough amount={amount} />
          {bonus > 0 && (
            <span className="block text-xs text-muted">
              {top({ low: raised(range.min), high: raised(range.max), bonus })}
            </span>
          )}
        </>
      ),
    },
  ];
}

function TypeChip({ entity }: { entity: Entity }) {
  return <Tag>{useClassedTypeLabel(entity)}</Tag>;
}

function TypeWord({ entity }: { entity: Entity }) {
  return <>{useClassedTypeLabel(entity)}</>;
}

function Para({ children }: { children: ReactNode }) {
  return <p className="mb-3 max-w-measure text-base leading-[1.6] sm:text-lead">{children}</p>;
}

function SubHeading({ children, count }: { children: ReactNode; count?: number }) {
  return (
    <h3 className="mt-4 mb-2 flex items-baseline gap-2 first:mt-0">
      {children}
      {count !== undefined && (
        <span className="font-sans text-fine font-bold text-muted tabular-nums">{count}</span>
      )}
    </h3>
  );
}

function WhereTable({
  planetoids,
  head,
  biomeLabel,
}: {
  planetoids: Planetoid[];
  head: [string, string, string];
  biomeLabel: (planetoid: Planetoid) => string;
}) {
  const biomes = planetoids.some((planetoid) => planetoid.biome !== "unknown");
  const reaches = planetoids.some((planetoid) => planetoid.unlock.value !== null);
  return (
    <ul className="max-w-[35rem]">
      {planetoids.map((planetoid) => (
        <li
          key={planetoid.id}
          className="border-b-2 border-dashed border-line py-2 first:pt-0 last:border-b-0"
        >
          <div className="font-display font-extrabold">
            <EntityLink entity={planetoid} icon />
          </div>
          {(biomes || reaches) && (
            <dl className="mt-0.5 flex flex-wrap gap-x-4 gap-y-0.5 text-small">
              {biomes && (
                <div className="flex gap-1.5">
                  <dt className="font-extrabold text-muted">{head[1]}</dt>
                  <dd>{biomeLabel(planetoid)}</dd>
                </div>
              )}
              {reaches && (
                <div className="flex gap-1.5">
                  <dt className="font-extrabold text-muted">{head[2]}</dt>
                  <dd>
                    <LocalizedField field={planetoid.unlock} />
                  </dd>
                </div>
              )}
            </dl>
          )}
        </li>
      ))}
    </ul>
  );
}

function MaterialsTable({ materials }: { materials: Materials; head: [string, string] }) {
  return (
    <ul className="max-w-[35rem]">
      {materials.items.map((item) => (
        <li
          key={item.id}
          className="flex items-center justify-between gap-3 border-b-2 border-dashed border-line py-1.5 first:pt-0 last:border-b-0"
        >
          <span className="min-w-0 font-semibold">
            <EntityLink entity={item} icon />
          </span>
          <span className="font-extrabold tabular-nums">×{materials.qty[item.id]}</span>
        </li>
      ))}
    </ul>
  );
}

function FactTable({ rows }: { rows: { label: string; value: ReactNode }[] }) {
  return (
    <dl className="mt-3 grid max-w-[35rem] grid-cols-[minmax(5.5rem,34%)_minmax(0,1fr)] gap-x-3.5 text-small">
      {rows.map((row, at) => (
        <Fragment key={row.label}>
          <dt className={`py-1.5 font-extrabold text-muted ${at > 0 ? "border-t-2 border-dashed border-line" : ""}`}>
            {row.label}
          </dt>
          <dd className={`py-1.5 ${at > 0 ? "border-t-2 border-dashed border-line" : ""}`}>{row.value}</dd>
        </Fragment>
      ))}
    </dl>
  );
}

const SIZE_TABLE = "creature-sizes";
const SET_TABLES: ReadonlySet<string> = new Set(["furniture-sets", "outfit-sets"]);
const GROWN_FROM_ROW = "Grown from";
const CROP_NAME_ROW = "Crop";
const GROW_ROWS = [GROWN_FROM_ROW, "Seed price", "Growth"];
const SOURCE_TREE_ROWS = ["Grows on", "Picked from", "Dropped by"];
const FORAGE_TYPE_ROW = "Type";
const INFOBOX_COVERED_BY: Readonly<Record<string, readonly string[]>> = {
  "crop-grades": ["Grade", "Rank"],
  "greenmarket-crops": ["Greenmarket price range"],
};

async function findByEnglishName(kinds: readonly Entity["kind"][], englishName: string): Promise<Entity | null> {
  const wanted = englishName.trim().toLowerCase();
  const lists = await Promise.all(kinds.map((kind) => listEntities(kind)));
  return lists.flat().find((other: Entity) => (other.name.eng ?? "").trim().toLowerCase() === wanted) ?? null;
}
const ISLETS_ROW = "Islets";
const REPEATED_ON_ENTRY = new Set(["creature-trivia", "galaxy-comparison", "quests", "neighbor-planner", SIZE_TABLE]);
const INFOBOX_TWINS: Readonly<Record<string, readonly string[]>> = {
  "bond-levels/bff-gifts": ["BFF Outfit", "Secret Recipe"],
};

const ENTRY_TITLES = [
  "neighbor-routines",
  "neighbor-homes",
  "neighbor-stories",
  "neighbor-requests",
  "creature-sizes",
  "islets",
  "furniture-sets",
  "outfit-sets",
] as const;

function isEntryTitle(key: string): key is (typeof ENTRY_TITLES)[number] {
  return (ENTRY_TITLES as readonly string[]).includes(key);
}

const BOND_QUEST_TABLES = new Set(["bond-levels", "neighbor-requests"]);
const REQUESTED_KINDS = ["crop", "forage"] as const;

const CRITTER_GROUPS: CritterCategory[] = ["fish", "bug", "critter"];
const LIVING_PREVIEW = 12;

const RELATION_TONE: Record<Exclude<BacklinkRelation, "partOf">, LeafTone> = {
  containedIn: "items",
  lovedBy: "neighbors",
  likedBy: "neighbors",
  usedIn: "recipes",
  craftedFrom: "recipes",
  spawnsHere: "gallery",
  foundHere: "gallery",
  runs: "shops",
  acceptedAt: "shops",
  spentOn: "starsea-call",
  featuredIn: "starsea-call",
  onIslets: "islets",
  encounterAt: "islets",
  worksWith: "neighbors",
  cookedWith: "gallery",
};

function tryOnFallback(pieces: readonly Entity[], label: string): ReactNode {
  const shown = pieces.filter((piece) => piece.icon).slice(0, 4);
  if (shown.length === 0) return null;
  return (
    <div className="infobox-pic section-clothing grid place-items-center p-4 sm:p-6">
      <SetCollage pieces={shown} label={label} />
    </div>
  );
}

const BLUEPRINT_PIECE_KINDS: ReadonlySet<string> = new Set(["furniture", "forage", "crop"]);

export async function EntityView({ entity }: { entity: Entity }) {
  const [locale, messages, t, format, rawBacklinks, siblings] = await Promise.all([
    getLocale(),
    getMessages(),
    getTranslations(),
    getSiteFormatter(),
    getBacklinks(refOf(entity)),
    getSiblings(entity),
  ]);
  const backlinks = await Promise.all(
    rawBacklinks.map(async (group) =>
      group.relation === "partOf"
        ? { ...group, entities: await Promise.all(group.entities.map(withSetIcon)) }
        : group,
    ),
  );
  const s = detailStrings(messages as Messages);
  const name = localize(entity.name, locale);
  const description = localize(entity.description, locale);
  const notes = localize(entity.notes, locale);
  const english = (text: Parameters<typeof inEnglish>[0]) => inEnglish(text, locale as Locale);
  const inEnglishNote = t("detail.shownInEnglish");
  const asWritten = (text: Parameters<typeof inEnglish>[0], body: ReactNode) => (
    <InEnglish shown={english(text)} note={inEnglishNote}>
      {body}
    </InEnglish>
  );

  const linked = (relation: BacklinkRelation): Entity[] =>
    backlinks.find((group) => group.relation === relation)?.entities ?? [];

  let shown: BacklinkRelation[] = [
    "lovedBy",
    "likedBy",
    "usedIn",
    "craftedFrom",
    "runs",
    "acceptedAt",
    "spentOn",
    "featuredIn",
    "partOf",
    "containedIn",
    "onIslets",
    "encounterAt",
    "worksWith",
    "cookedWith",
  ];

  const rich = {
    b: (chunks: ReactNode) => <b className="font-extrabold">{chunks}</b>,
    i: (chunks: ReactNode) => <i>{chunks}</i>,
  };
  const quiet = (text: string) => <p className="text-muted">{text}</p>;
  const biomeLabel = (planetoid: Planetoid) => t(`biome.${planetoid.biome}`);
  const whereHead: [string, string, string] = [t("kinds.planetoid"), s.biome, s.acquisition.planetoid];
  const starRow = (entity.extra ?? []).find((row) => localize(row.label, "eng").toLowerCase() === STAR_PRICES);
  const starPrices = starRow ? parseStarPrices(localize(starRow.value, "eng")).filter((price) => price > 0) : [];
  const hiddenRows = new Set<string>();
  const extraByLabel = new Map((entity.extra ?? []).map((row) => [row.label.eng ?? "", row]));
  const added: InfoRow[] = [
    ...(entity.extra ?? [])
      .filter((row) => row !== starRow || starPrices.length <= 1)
      .map((row) => {
        const written = localize(row.label, locale);
        const relabel = extraLabel(row.label.eng);
        const label = relabel ? t(`detail.extraLabel.${relabel}`) : written;
        const value = withoutOwnLabel(withoutOwnLabel(localize(row.value, locale), written), label);
        return {
          label,
          eng: row.label.eng,
          value: row.href?.startsWith("https://") ? (
            <a
              href={row.href}
              target="_blank"
              rel="noopener nofollow"
              lang={english(row.value) ? "en" : undefined}
              className="link whitespace-pre-line"
            >
              {value}
            </a>
          ) : (
            <span lang={english(row.value) ? "en" : undefined} className="whitespace-pre-line">
              {value}
            </span>
          ),
        };
      }),
    ...(entity.addedInPatch
      ? [{ label: s.added, value: t("shell.changePatch", { patch: entity.addedInPatch }) }]
      : []),
  ];

  const chips: ReactNode[] = [<TypeChip key="type" entity={entity} />];
  if (entity.community) chips.push(<Tag key="community">{t("detail.community")}</Tag>);
  const lead: ReactNode[] = [];
  let leadBlock: ReactNode = null;
  let infoLead: ReactNode = null;
  let infoArt: ReactNode = null;
  const dough = t("profit.dough");
  const sections: Section[] = [];
  let groups: InfoGroup[] = [];
  let hasUnknown = false;
  const inLead = new Set<string>();
  const leadColumns: Record<string, ReadonlySet<string>> = {};
  const leadFacts = (facts: Fact[]): Fact[] => {
    for (const fact of facts) inLead.add(fact.label);
    return facts;
  };
  const [allShops, ownMentions] = await Promise.all([listEntities("shop"), getDataMentions(entity.id)]);
  const offerOf = (mentions: DataMention[]): Offer | null => {
    const offer = shopOffer(mentions, locale as Locale);
    if (!offer) return null;
    const page = allShops.find((shop) => shop.stock && offer.section.startsWith(shop.stock.prefix)) ?? null;
    return { ...offer, page };
  };
  const offerValue = (offer: Offer): ReactNode => {
    const shop = offer.page ? <EntityLink entity={offer.page} /> : offer.shop;
    if (offer.price === null) return shop;
    return t.rich("detail.shopOffer", {
      shop: () => shop,
      price: format.number(offer.price),
      currency: offer.currency,
    });
  };
  const listings = listingsFromMentions(entity.id, ownMentions, locale as Locale);
  const listingLine = (listing: ShopListing): ReactNode => {
    const page = allShops.find((shop) => shop.stock && listing.sectionId.startsWith(shop.stock.prefix)) ?? null;
    return (
      <span key={`${listing.shop}-${listing.currencyKey}`} className="block">
        {t.rich("detail.shopListingLinked", {
          shop: () => (page ? <EntityLink entity={page} /> : listing.shop),
          price: format.number(listing.price),
          currency: listing.currency,
        })}
        {listing.temporary ? ` ${t("detail.shopListingLimited")}` : ""}
      </span>
    );
  };
  const listingValue = (): ReactNode => listings.map(listingLine);
  const listingRow = (): { label: string; value: ReactNode }[] =>
    listings.length > 0 ? [{ label: s.buyPrice, value: listingValue() }] : [];
  const sellsLines = new Set<string>();
  const sells = (price: number): string => {
    const line = t("detail.lead.sells", { price: format.number(price), currency: dough });
    sellsLines.add(line);
    return line;
  };

  switch (entity.kind) {
    case "neighbor": {
      const [loved, liked, disliked] = await Promise.all([
        resolveRefs(entity.lovedGifts),
        resolveRefs(entity.likedGifts),
        resolveRefs(entity.dislikedGifts ?? []),
      ]);
      const pronouns = PRONOUN_FREE.has(locale as Locale) ? undefined : entity.pronouns;
      const galaxy = entity.galaxy;
      if (galaxy?.value) chips.push(<Tag key="galaxy">{t(`galaxy.${galaxy.value}`)}</Tag>);
      if (pronouns?.value) chips.push(<Tag key="pronouns">{t(`pronouns.${pronouns.value}`)}</Tag>);
      const birthday = entity.birthday.value
        ? format.dateTime(new Date(Date.UTC(2024, entity.birthday.value.month - 1, entity.birthday.value.day)), {
            month: "long",
            day: "numeric",
            timeZone: "UTC",
          })
        : null;
      const npc = entity.role === "npc";
      lead.push(t.rich(npc ? "detail.lead.npcPlain" : "detail.lead.neighborPlain", { ...rich, name }));
      infoLead = (
        <>
          {birthday && (
            <p className="mt-3 flex items-baseline justify-between gap-3">
              <span className="text-small font-extrabold text-muted">{s.birthday}</span>
              <span className="font-display text-lead font-extrabold">{birthday}</span>
            </p>
          )}
          {loved.length > 0 && <LovesRow title={s.loves} entities={loved} locale={locale as Locale} />}
        </>
      );
      groups = [
        {
          title: s.details,
          rows: added,
        },
      ];
      if (!npc && (loved.length === 0 || liked.length + disliked.length > 0)) {
        sections.push({
          id: "gifts",
          title: s.giftsTitle,
          tone: "neighbors",
          body:
            loved.length + liked.length + disliked.length === 0 ? (
              <p className="text-muted">
                <UnknownSlip className="mr-1.5 align-baseline" />
                {s.noGifts}
              </p>
            ) : (
              <>
                {liked.length > 0 && (
                  <>
                    <SubHeading count={liked.length}>{s.likedGifts}</SubHeading>
                    <RelRow entities={liked} />
                  </>
                )}
                {disliked.length > 0 && (
                  <>
                    <SubHeading count={disliked.length}>{s.dislikedGifts}</SubHeading>
                    <RelRow entities={disliked} />
                  </>
                )}
              </>
            ),
        });
      }
      if (entity.unlock.value !== null) {
        sections.push({
          id: "meet",
          title: s.acquisition.neighbor,
          tone: "neighbors",
          body: (
            <Para>
              <LocalizedField field={entity.unlock} />
            </Para>
          ),
        });
      }
      break;
    }

    case "critter": {
      const rules: SpawnAnswer[] = await Promise.all(
        entity.spawn.map(async (rule) => ({
          planetoids: await resolveRefs(rule.biomes),
          seasons: rule.seasons,
          hours: rule.hours,
          weather: rule.weather,
        })),
      );
      const places = [...new Map(rules.flatMap((rule) => rule.planetoids).map((p) => [p.id, p])).values()];
      hasUnknown = isUnknown(entity.sellPrice);
      chips.push(<Rarity key="rarity" rarity={entity.rarity.value} tag />);
      lead.push(t.rich("detail.lead.critterPlain", { ...rich, name, type: s.critterNoun[entity.category] }));
      hiddenRows.add(ISLETS_ROW);
      const sizes = ownMentions.find((mention) => mention.key === SIZE_TABLE)?.rows[0];
      const sizeText =
        sizes && typeof sizes.min === "number" && typeof sizes.max === "number"
          ? t("catchRecords.cm", {
              size: sizes.min === sizes.max ? format.number(sizes.min) : `${format.number(sizes.min)}–${format.number(sizes.max)}`,
            })
          : null;
      if (entity.sellPrice.value !== null) {
        lead.push(sells(entity.sellPrice.value));
      }
      if (places.length === 0) hasUnknown = true;
      const className = creatureClassName(entity, locale);
      const dishes = await resolveRefs(entity.cooksInto ?? []);
      const single = rules.length === 1 ? rules[0] : null;
      const varies = (
        <a href="#when" className="link">
          {s.varies}
        </a>
      );
      groups = [
        {
          title: s.details,
          rows: [
            { label: s.type, value: <TypeWord entity={entity} /> },
            { label: s.rarity, value: <Rarity rarity={entity.rarity.value} /> },
            ...(className && entity.classKey
              ? [
                  {
                    label: s.countsAs,
                    value: (
                      <Link href={classHref(entity.classKey)} className="link">
                        {className}
                      </Link>
                    ),
                  },
                ]
              : []),
            {
              label: s.sellPrice,
              value:
                starPrices.length > 1 ? (
                  <StarPriceList
                    prices={starPrices.map((price, at) => ({
                      stars: at + 1,
                      label: t("profit.stars", { count: at + 1 }),
                      amount: format.number(price),
                    }))}
                  />
                ) : (
                  <SellPrice field={entity.sellPrice} />
                ),
            },
          ],
        },
        {
          title: s.availability,
          rows: [
            ...(places.length > 0 ? [{ label: s.where, value: <EntityLinks entities={places} /> }] : []),
            ...(rules.length > 0
              ? [
                  { label: s.season, value: single ? <SeasonWords seasons={single.seasons} /> : varies },
                  { label: s.time, value: single ? <TimeWords hours={single.hours} /> : varies },
                  { label: s.weather, value: single ? <WeatherWords weather={single.weather} /> : varies },
                ]
              : []),
            ...added,
          ],
        },
      ];
      leadBlock = (
        <FactStrip
          facts={leadFacts([
            { label: s.where, value: places.length > 0 ? <EntityLinks entities={places} /> : <UnknownSlip /> },
            ...(rules.length > 0
              ? [
                  { label: s.season, value: single ? <SeasonWords seasons={single.seasons} /> : varies },
                  { label: s.time, value: single ? <TimeWords hours={single.hours} /> : varies },
                  { label: s.weather, value: single ? <WeatherWords weather={single.weather} /> : varies },
                ]
              : []),
            ...(sizeText ? [{ label: s.size, value: <span className="tabular-nums">{sizeText}</span> }] : []),
          ])}
        />
      );
      if (places.length > 0) {
        sections.push({
          id: "where",
          title: s.whereTitle,
          tone: "gallery",
          body: <WhereTable planetoids={places} head={whereHead} biomeLabel={biomeLabel} />,
        });
      }
      if (dishes.length > 0) {
        sections.push({
          id: "cooks-into",
          title: t("relation.cooksInto"),
          tone: "recipes",
          body: <RelRow entities={dishes} />,
        });
      }
      if (rules.length > 0) {
        sections.push({
          id: "when",
          title: s.whenTitle,
          tone: "gallery",
          body: rules.map((rule, index) => (
            <div key={index} className={index > 0 ? "mt-5 border-t-4 border-dotted border-line pt-4" : undefined}>
              {rules.length > 1 && rule.planetoids.length > 0 && (
                <p className="mb-2 font-extrabold">
                  {t.rich("detail.onPlaces", {
                    places: () =>
                      joinList(
                        locale,
                        rule.planetoids.map((p) => localize(p.name, locale)),
                      ),
                  })}
                </p>
              )}
              {!single && (
                <>
                  <div className="flex flex-wrap gap-1.5">
                    <SeasonChips seasons={rule.seasons} />
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <WeatherChips weather={rule.weather} />
                  </div>
                </>
              )}
              <HourStrip hours={rule.hours} />
              <Note>
                {rule.hours && rule.hours.length > 0
                  ? t.rich("detail.outDuring", {
                      ...rich,
                      ranges: new Intl.ListFormat(HTML_LANG[locale], { type: "conjunction", style: "narrow" })
                        .format(rule.hours.map(hourRange)),
                    })
                  : s.outAllDay}{" "}
                {rule.weather && rule.weather.length > 0 && rule.weather.length < WEATHERS.length
                  ? t("detail.onlyWeather", {
                      weather: rule.weather.map((kind) => t(`weather.${kind}`)).join(", "),
                    })
                  : s.anyWeatherNote}
              </Note>
            </div>
          )),
        });
      }
      break;
    }

    case "crop": {
      hasUnknown = isUnknown(entity.sellPrice);
      lead.push(
        entity.seasons.length > 0 && entity.seasons.length < 4
          ? t.rich("detail.lead.cropSeasons", {
              ...rich,
              name,
              seasons: new Intl.ListFormat(HTML_LANG[locale], { type: "conjunction" }).format(
                entity.seasons.map((season) => t(`season.${season}`)),
              ),
            })
          : t.rich("detail.lead.crop", { ...rich, name }),
      );
      if (entity.sellPrice.value !== null) {
        lead.push(sells(entity.sellPrice.value));
      }
      const growth = (
        <Value field={entity.growthDays}>
          {(value) => `${value} ${value === 1 ? s.day : s.days}`}
        </Value>
      );
      leadBlock = (
        <FactStrip
          facts={leadFacts([
            { label: s.growIn, value: <SeasonWords seasons={entity.seasons} /> },
            ...known(entity.growthDays, { label: s.growthTime, value: growth }),
            { label: s.sellPrice, value: <SellPrice field={entity.sellPrice} /> },
          ])}
        />
      );
      groups = [
        {
          title: s.details,
          rows: [
            { label: s.type, value: <TypeWord entity={entity} /> },
            { label: s.sellPrice, value: <SellPrice field={entity.sellPrice} /> },
            ...known(entity.seedPrice, { label: s.seedPrice, value: <Price field={entity.seedPrice} /> }),
          ],
        },
        {
          title: s.growing,
          rows: [
            { label: s.growIn, value: <SeasonWords seasons={entity.seasons} /> },
            ...known(entity.growthDays, { label: s.growthTime, value: growth }),
            ...known(entity.regrows, { label: s.regrows, value: <Value field={entity.regrows} /> }),
            ...added,
          ],
        },
      ];
      const seedName = (entity.extra ?? []).find((row) => row.label.eng === GROWN_FROM_ROW)?.value.eng;
      const seed = seedName ? await findByEnglishName(["item", "crop", "forage"], seedName) : null;
      const growRows = [
        ...added
          .filter((row) => row.eng && GROW_ROWS.includes(row.eng))
          .sort((a, b) => GROW_ROWS.indexOf(a.eng!) - GROW_ROWS.indexOf(b.eng!))
          .map((row) => (row.eng === GROWN_FROM_ROW && seed ? { ...row, value: <EntityLink entity={seed} icon /> } : row)),
        ...known(entity.seedPrice, { label: s.seedPrice, value: <Price field={entity.seedPrice} /> }),
        ...known(entity.regrows, { label: s.regrows, value: <Value field={entity.regrows} /> }),
      ];
      for (const row of [...GROW_ROWS, CROP_NAME_ROW]) hiddenRows.add(row);
      if (growRows.length > 0) {
        sections.push({
          id: "grow",
          title: s.acquisition.crop,
          tone: "gallery",
          body: <FactTable rows={growRows} />,
        });
      }
      break;
    }

    case "forage": {
      const planetoids = await resolveRefs(entity.locations);
      hasUnknown = isUnknown(entity.sellPrice);
      const family = inheritsFrom(entity) ? await getEntity("forage", inheritsFrom(entity)!) : null;
      const inherited = (family?.extra ?? [])
        .filter((row) => INHERITED_ROWS.has(row.label.eng ?? ""))
        .map((row) => ({ label: localize(row.label, locale), value: localize(row.value, locale) }));
      const treeRow = (entity.extra ?? []).find((row) => SOURCE_TREE_ROWS.includes(row.label.eng ?? ""));
      const tree = treeRow?.value.eng ? await findByEnglishName(["forage", "crop"], treeRow.value.eng) : null;
      lead.push(
        planetoids.length > 0
          ? t.rich("detail.lead.forage", { ...rich, name, places: () => <EntityLinks entities={planetoids} /> })
          : tree
            ? t.rich("detail.lead.forageTree", { ...rich, name, tree: () => <EntityLink entity={tree} /> })
            : t.rich("detail.lead.foragePlain", { ...rich, name }),
      );
      if (entity.sellPrice.value !== null) {
        lead.push(sells(entity.sellPrice.value));
      }
      if (planetoids.length === 0 && !treeRow) hasUnknown = true;
      leadBlock = (
        <FactStrip
          facts={leadFacts([
            {
              label: s.where,
              value:
                planetoids.length > 0 ? (
                  <EntityLinks entities={planetoids} />
                ) : tree ? (
                  <EntityLink entity={tree} />
                ) : treeRow ? (
                  localize(treeRow.value, locale)
                ) : (
                  <UnknownSlip />
                ),
            },
            { label: s.season, value: <SeasonWords seasons={entity.seasons} /> },
            { label: s.sellPrice, value: <SellPrice field={entity.sellPrice} /> },
          ])}
        />
      );
      groups = [
        {
          title: s.details,
          rows: [
            { label: s.type, value: <TypeWord entity={entity} /> },
            { label: s.sellPrice, value: <SellPrice field={entity.sellPrice} /> },
            ...listingRow(),
            ...inherited,
          ],
        },
        {
          title: s.availability,
          rows: [
            ...(planetoids.length > 0 ? [{ label: s.where, value: <EntityLinks entities={planetoids} /> }] : []),
            { label: s.season, value: <SeasonWords seasons={entity.seasons} /> },
            ...added.map((row) =>
              row.eng === FORAGE_TYPE_ROW
                ? { ...row, label: s.forageKind }
                : tree && row.eng === treeRow?.label.eng
                  ? { ...row, value: <EntityLink entity={tree} />, translated: true }
                  : row,
            ),
          ],
        },
      ];
      if (planetoids.length > 0) {
        sections.push({
          id: "where",
          title: s.whereTitle,
          tone: "gallery",
          body: <WhereTable planetoids={planetoids} head={whereHead} biomeLabel={biomeLabel} />,
        });
      }
      break;
    }

    case "clothing": {
      const startUnlocked = (entity.extra ?? []).some((row) => row.label.eng === DEFAULT_UNLOCKED_ROW);
      hasUnknown = !startUnlocked && isUnknown(entity.sellPrice);
      const category = s.clothingCategory[entity.category];
      chips.push(<Tag key="category">{category}</Tag>);
      const offer = offerOf(ownMentions);
      if (offer && offer.price !== null) leadColumns[SHOP_TABLE] = new Set(["price", "currency"]);
      const setRow = (entity.extra ?? []).find((row) => row.label.eng === SET_ROW);
      const setName = setRow?.value.eng;
      const ownSet = setPage(linked("partOf"), "outfit-set", setName, true);
      const noun = t(`detail.clothingNoun.${entity.category}`);
      lead.push(
        ownSet || setRow
          ? t.rich("detail.lead.clothingSet", {
              ...rich,
              name,
              noun,
              set: () => (ownSet ? <EntityLink entity={ownSet} /> : localize(setRow!.value, locale)),
            })
          : t.rich("detail.lead.clothing", { ...rich, name, noun }),
      );
      if (entity.sellPrice.value !== null) {
        lead.push(sells(entity.sellPrice.value));
      }
      groups = [
        {
          title: s.details,
          rows: [
            { label: s.category, value: category },
            ...(startUnlocked ? [] : [{ label: s.sellPrice, value: <SellPrice field={entity.sellPrice} /> }]),
            ...added.map((row) =>
              row.eng === HOW_TO_GET_ROW && offer
                ? { ...row, value: offerValue(offer), translated: true }
                : row.eng === SET_ROW && ownSet
                  ? { ...row, value: <EntityLink entity={ownSet} />, translated: true }
                  : row,
            ),
          ],
        },
      ];
      break;
    }

    case "item": {
      const [held, related] = await Promise.all([
        resolveMaterials(entity.contents),
        resolveRefs(entity.related),
      ]);
      hasUnknown = isUnknown(entity.sellPrice);
      const category = s.itemCategory[entity.category];
      chips.push(<Tag key="category">{category}</Tag>);
      lead.push(t.rich(`detail.lead.item.${entity.category}`, { ...rich, name }));
      if (entity.sellPrice.value !== null) {
        lead.push(sells(entity.sellPrice.value));
      }
      const offer = offerOf(ownMentions);
      if (offer && offer.price !== null) leadColumns[SHOP_TABLE] = new Set(["price", "currency"]);
      const grows = (await listEntities("crop")).filter((crop) =>
        (crop.extra ?? []).some(
          (row) => row.label.eng === GROWN_FROM_ROW && row.value.eng?.trim().toLowerCase() === entity.name.eng?.trim().toLowerCase(),
        ),
      );
      groups = [
        {
          title: s.details,
          rows: [
            { label: s.category, value: category },
            ...listingRow(),
            { label: s.sellPrice, value: <SellPrice field={entity.sellPrice} /> },
            ...added,
          ],
        },
      ];
      if (grows.length > 0) {
        sections.push({
          id: "grows-into",
          title: t("detail.growsInto"),
          tone: "gallery",
          body: <RelRow entities={grows} />,
        });
      }
      if (held.items.length > 0) {
        sections.push({
          id: "holds",
          title: s.holds,
          tone: "items",
          body: <MaterialsTable materials={held} head={[s.material, s.quantity]} />,
        });
      }
      if (related.length > 0) {
        sections.push({
          id: "related",
          title: s.related,
          tone: "items",
          body: <RelRow entities={related} />,
        });
      }
      break;
    }

    case "currency": {
      if (!description) lead.push(t.rich("detail.lead.currency", { ...rich, name }));
      const [pools, poolTable] = await Promise.all([listEntities("banner"), getDataTable(POOL_TABLE)]);
      const wanted = entity.name.eng?.trim().toLowerCase();
      const exchanges = new Set(
        (poolTable?.sections ?? [])
          .filter((section) =>
            section.rows.some((row) =>
              Object.values(row).some(
                (cell) =>
                  Array.isArray(cell) &&
                  cell.some((item) => item.ref === entity.id || item.name.eng?.trim().toLowerCase() === wanted),
              ),
            ),
          )
          .filter((section) => section.id.startsWith("exchange-"))
          .map((section) => section.id),
      );
      const spend = [
        ...allShops.filter((shop) => shop.currencies.some((ref) => ref.id === entity.id)),
        ...pools.filter((pool) => pool.tables.some((pick) => pick.table === POOL_TABLE && exchanges.has(pick.section))),
        ...linked("spentOn"),
      ].filter((other, at, list) => list.findIndex((each) => each.id === other.id) === at);
      shown = shown.filter((relation) => relation !== "acceptedAt" && relation !== "spentOn");
      const rows = added.map((row) =>
        row.eng === SPENT_ROW && spend.length > 0 ? { ...row, value: <EntityLinks entities={spend} />, translated: true } : row,
      );
      groups = rows.length > 0 ? [{ title: s.details, rows }] : [];
      if (spend.length > 0) {
        sections.push({
          id: "spend",
          title: t("detail.whereToSpend"),
          tone: "shops",
          body: <RelRow entities={spend} />,
        });
      }
      break;
    }

    case "shop": {
      const [keeper, accepted, table] = await Promise.all([
        entity.keeper ? resolveRef(entity.keeper) : null,
        resolveRefs(entity.currencies),
        entity.stock ? getDataTable(entity.stock.table) : null,
      ]);
      const shelves = shopShelves(table, entity.stock);
      if (!description) lead.push(t.rich("detail.lead.shop", { ...rich, name }));
      const rows = [
        ...(keeper ? [{ label: s.keeper, value: <EntityLink entity={keeper} /> }] : []),
        ...(accepted.length > 0
          ? [{ label: s.currency, value: <EntityLinks entities={accepted} /> }]
          : []),
        ...added,
      ];
      groups = rows.length > 0 ? [{ title: s.details, rows }] : [];
      if (entity.stock && shelves.length > 0) {
        const lists = await Promise.all(ENTITY_KINDS.map((kind) => listEntities(kind)));
        const byId = new Map<string, Entity>(lists.flat().map((other) => [other.id, other]));
        sections.push({
          id: "stock",
          title: s.stock,
          tone: "shops",
          body: (
            <>
              <ul className="flex flex-col gap-2.5">
                {shelves.map((shelf, at) => {
                  const shown = shownTable(shelf.columns, shelf.rows, locale as Locale, (id) =>
                    byId.get(id),
                  );
                  return (
                    <li key={shelf.id}>
                      <Shelf
                        name="shelf"
                        openWide={at === 0}
                        title={
                          <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                            {shelfTitle(localize(shelf.title, locale), locale)}
                            <span className="font-sans text-fine font-bold text-muted tabular-nums">
                              {t("data.items", { count: shelf.rows.length })}
                            </span>
                          </span>
                        }
                      >
                        <div className="mt-2 pb-1">
                          <DataSectionTable
                            columns={shown.columns}
                            rows={shown.rows}
                            lang={HTML_LANG[locale as Locale]}
                            counted={false}
                          />
                        </div>
                      </Shelf>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-3 text-small">
                <Link href={`/data/${entity.stock.table}`} className="link font-extrabold">
                  {t("data.seeTable")}
                </Link>
              </p>
            </>
          ),
        });
      }
      break;
    }

    case "banner": {
      const tableKeys = [...new Set(entity.tables.map((pick) => pick.table))];
      const [costs, featured, loaded] = await Promise.all([
        resolveRefs(entity.currencies),
        resolveRefs(entity.featured),
        Promise.all(tableKeys.map((key) => getDataTable(key))),
      ]);
      const parts = bannerParts(
        entity.tables,
        new Map(tableKeys.map((key, at) => [key, loaded[at]])),
      );
      const status = t(`bannerStatus.${entity.status}`);
      chips.push(<Tag key="status">{status}</Tag>);
      const ends = entity.schedule ? scheduleEnd(entity.schedule) : null;
      const endDate = ends
        ? new Intl.DateTimeFormat(HTML_LANG[locale as Locale], {
            day: "numeric",
            month: "short",
            year: "numeric",
            timeZone: "UTC",
          }).format(ends.date)
        : "";
      const endText = !ends
        ? null
        : ends.utcOffset === null
          ? t("bannerSchedule.serverTime", { date: endDate, time: ends.time })
          : t("bannerSchedule.fixedOffset", { date: endDate, time: ends.time, offset: ends.utcOffset });
      const notice = entity.schedule?.noticeUrl;
      lead.push(
        t.rich("detail.lead.banner", { ...rich, name }),
        t.rich("detail.lead.bannerTracker", {
          tracker: t("starseaCall.title"),
          link: (chunks: ReactNode) => (
            <Link href="/tools/starsea-call-tracker" className="link">
              {chunks}
            </Link>
          ),
        }),
      );
      groups = [
        {
          title: s.details,
          rows: [
            ...(costs.length > 0 ? [{ label: s.costs, value: <EntityLinks entities={costs} /> }] : []),
            { label: s.status, value: status },
            ...(endText ? [{ label: t("bannerSchedule.ends"), value: endText }] : []),
            ...(notice
              ? [
                  {
                    label: t("bannerSchedule.source"),
                    value: (
                      <a href={notice} target="_blank" rel="noopener" className="link">
                        {t("bannerSchedule.notice")}
                      </a>
                    ),
                  },
                ]
              : []),
            ...added,
          ],
        },
      ];
      if (featured.length > 0) {
        sections.push({
          id: "featured",
          title: s.featured,
          tone: "starsea-call",
          body: <RelRow entities={featured} />,
        });
      }
      const sellsClothing =
        featured.some((piece) => piece.kind === "clothing") ||
        parts.some(({ section }) => rowRefs(section.rows).some((ref) => ref.startsWith("clothing.")));
      if (sellsClothing) {
        sections.push({
          id: "try-on",
          title: t("studio.tryOn"),
          tone: "starsea-call",
          body: (
            <SetTryOn
              setSlug={entity.slug}
              returnKey={`call:${entity.slug}`}
              label={t("studio.stageLabel")}
              fallback={tryOnFallback(featured.filter((piece) => piece.kind === "clothing"), name)}
            />
          ),
        });
      }
      if (parts.length > 0) {
        const lists = await Promise.all(ENTITY_KINDS.map((kind) => listEntities(kind)));
        const byId = new Map<string, Entity>(lists.flat().map((other) => [other.id, other]));
        const fullTables = [...new Set(parts.map((part) => part.table))];
        parts.forEach(({ section }, at) => {
          const shown = shownTable(section.columns, section.rows, locale as Locale, (id) =>
            byId.get(id),
          );
          const role = section.id.startsWith("exchange-") ? "exchange" : section.id.startsWith("pool-") ? "pool" : null;
          sections.push({
            id: section.id,
            title: role ? t(role === "pool" ? "detail.poolPulls" : "detail.poolExchange") : localize(section.title, locale),
            tone: "starsea-call",
            body: (
              <>
                <DataSectionTable
                  columns={shown.columns}
                  rows={shown.rows}
                  lang={HTML_LANG[locale as Locale]}
                />
                {at === parts.length - 1 &&
                  fullTables.map((table) => (
                    <p key={table} className="mt-3 text-small">
                      <Link href={`/data/${table}`} className="link inline-flex min-h-11 items-center font-extrabold">
                        {t("detail.everyPool")}
                      </Link>
                    </p>
                  ))}
              </>
            ),
          });
        });
      }
      break;
    }

    case "islet": {
      const [creatures, specialties, neighbor, table] = await Promise.all([
        resolveRefs(entity.creatures),
        resolveRefs(entity.specialties),
        entity.neighbor ? resolveRef(entity.neighbor) : null,
        entity.zone ? getDataTable(entity.zone.table) : null,
      ]);
      const zone = zoneSection(table, entity.zone);
      const appearsIn = zoneCell(zone, entity.name.eng);
      const meetsOnly = entity.type === "encounter" && entity.unlock.value === null;
      const type = t(`isletType.${entity.type}`);
      const voyage = (chunks: ReactNode) => (
        <Link href="/tools/starsea-voyage" className="link">
          {chunks}
        </Link>
      );
      hasUnknown = !meetsOnly && isUnknown(entity.unlock);
      if (entity.icon) {
        infoArt = (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={entity.icon}
            alt={name}
            loading="eager"
            decoding="async"
            className="aspect-video w-full rounded-ctl object-cover"
          />
        );
      }
      if (entity.type !== "other") chips.push(<Tag key="isletType">{type}</Tag>);
      if (entity.galaxy) chips.push(<Tag key="galaxy">{t(`galaxy.${entity.galaxy}`)}</Tag>);
      lead.push(
        entity.type === "encounter" && neighbor
          ? t.rich("detail.lead.isletEncounter", {
              ...rich,
              name,
              neighbor: () => <EntityLink entity={neighbor} />,
            })
          : t.rich(`detail.lead.islet.${entity.type}`, { ...rich, name }),
        t.rich("detail.lead.isletVoyage", { tool: t("voyage.title"), link: voyage }),
      );
      groups = [
        {
          title: s.details,
          rows: [
            { label: s.type, value: type },
            ...(entity.galaxy ? [{ label: s.galaxy, value: t(`galaxy.${entity.galaxy}`) }] : []),
            ...(zone
              ? [{ label: s.zone, value: voyage(localize(appearsIn ?? zone.title, locale)) }]
              : []),
            ...(meetsOnly
              ? []
              : [{ label: t("browse.labels.unlock"), value: <LocalizedField field={entity.unlock} /> }]),
            ...(entity.tiers
              ? [
                  {
                    label: t("voyage.tiers"),
                    value: (
                      <ul>
                        {localize(entity.tiers, locale)
                          .split(/\s*·\s*/)
                          .map((tier) => (
                            <li key={tier} className="whitespace-nowrap tabular-nums">
                              {tier}
                            </li>
                          ))}
                      </ul>
                    ),
                  },
                ]
              : []),
            ...added,
          ],
        },
      ];
      if (neighbor) {
        sections.push({
          id: "neighbor",
          title: t("kinds.neighbor"),
          tone: "neighbors",
          body: <RelRow entities={[neighbor]} />,
        });
      }
      if (creatures.length > 0) {
        sections.push({
          id: "creatures",
          title: t("voyage.creatures"),
          tone: "gallery",
          body: <RelRow entities={creatures} />,
        });
      }
      if (specialties.length > 0) {
        sections.push({
          id: "specialties",
          title: t("voyage.specialties"),
          tone: "gallery",
          body: <RelRow entities={specialties} />,
        });
      }
      break;
    }

    case "furniture-set":
    case "outfit-set": {
      const pieces = await resolveRefs(entity.pieces);
      const pieceMentions = await Promise.all(pieces.map((piece) => getDataMentions(piece.id)));
      const offers = pieceMentions.map((mentions) => offerOf(mentions));
      const first = offers[0];
      const oneShop =
        first?.page && first.price !== null && offers.every(
          (offer) => offer?.page?.id === first.page?.id && offer?.price !== null && offer?.currency === first.currency,
        )
          ? first
          : null;
      const { totals, unsold } = setTotals(
        pieces.map((piece, index) => listingsFromMentions(piece.id, pieceMentions[index], locale as Locale)),
      );
      const totalRows = totals.map((entry) => ({
        label: s.totalPrice,
        value:
          entry.covered === pieces.length
            ? `${format.number(entry.total)} ${entry.currency}`
            : [
                t("detail.setPartialTotal", {
                  price: format.number(entry.total),
                  currency: entry.currency,
                  covered: entry.covered,
                }),
                unsold > 0 ? t("detail.setUnsold", { count: unsold }) : "",
              ]
                .filter(Boolean)
                .join("; "),
      }));
      const collage = pieces.filter((piece) => piece.icon).slice(0, 4);
      if (collage.length > 0) infoArt = <SetCollage pieces={collage} label={name} />;
      lead.push(t.rich(`detail.lead.${entity.kind}`, { ...rich, name, count: pieces.length }));
      groups = [
        {
          title: s.details,
          rows: [
            ...(oneShop?.page ? [{ label: t("itemFinder.types.shop"), value: <EntityLink entity={oneShop.page} /> }] : []),
            ...totalRows,
            ...(pieces.length > 0
              ? [
                  {
                    label: t("plate.found"),
                    value: (
                      <span className="tabular-nums">
                        <FoundCount ids={pieces.map((piece) => piece.id)} /> / {format.number(pieces.length)}
                      </span>
                    ),
                  },
                ]
              : []),
            ...added,
          ],
        },
      ];
      if (pieces.length > 0) {
        sections.push({
          id: "pieces",
          title: s.pieces,
          tone: KIND_SEGMENT[entity.kind],
          body: <RelRow entities={pieces} />,
        });
      }
      if (entity.kind === "outfit-set") {
        sections.push({
          id: "try-on",
          title: t("studio.tryOn"),
          tone: KIND_SEGMENT[entity.kind],
          body: <SetTryOn setSlug={entity.slug} returnKey={`set:${entity.slug}`} label={t("studio.stageLabel")} fallback={tryOnFallback(pieces, name)} />,
        });
      }
      break;
    }

    case "furniture": {
      const recipes = linked("craftedFrom").filter((e): e is Recipe => e.kind === "recipe");
      if (entity.recipe) {
        const own = await resolveRef(entity.recipe);
        if (own && !recipes.some((recipe) => recipe.id === own.id)) recipes.unshift(own);
      }
      const crafting = await Promise.all(
        recipes.map(async (recipe) => ({ recipe, materials: await resolveMaterials(recipe.materials) })),
      );
      shown = shown.filter((relation) => relation !== "craftedFrom");
      const cardSource = (recipe: Recipe) =>
        (recipe.extra ?? []).find((row) => row.label.eng === OBTAINED_ROW);
      hasUnknown =
        isUnknown(entity.size, entity.sellPrice) ||
        recipes.some((recipe) => isUnknown(recipe.unlock) && !(isInspoCard(recipe) && cardSource(recipe)));
      const category = s.furnitureCategory[entity.category];
      const ownSet = setPage(
        linked("partOf"),
        "furniture-set",
        entity.setTheme.value ?? undefined,
        true,
      );
      chips.push(<Tag key="category">{category}</Tag>);
      const offer = shopOffer(ownMentions, locale as Locale);
      const furnitureOffer = offerOf(ownMentions);
      const obtained = (entity.extra ?? []).find((row) => SOURCE_ROWS.has(row.label.eng ?? ""));
      lead.push(t.rich(locale === DEFAULT_LOCALE ? "detail.lead.furnitureKind" : "detail.lead.furniture", { ...rich, name, category: category.toLowerCase(), kind: entity.category }));
      if (offer && offer.price !== null) leadColumns[SHOP_TABLE] = new Set(["price", "currency"]);
      if (recipes.length === 0 && obtained && (!offer || localize(obtained.value, locale).includes(offer.shop))) {
        inLead.add(localize(obtained.label, locale));
      }
      if (entity.setTheme.value) lead.push(t("detail.lead.set", { set: entity.setTheme.value }));
      if (recipes.length === 0 && !offer && !obtained) hasUnknown = true;
      leadBlock = (
        <FactStrip
          facts={leadFacts([
            {
              label: s.acquisition.furniture,
              value:
                recipes.length > 0 ? (
                  <EntityLinks entities={recipes} />
                ) : offer ? (
                  furnitureOffer?.page ? <EntityLink entity={furnitureOffer.page} /> : offer.shop
                ) : obtained ? (
                  localize(obtained.value, locale)
                ) : (
                  <UnknownSlip />
                ),
            },
            ...listingRow(),
            {
              label: s.size,
              value: <Value field={entity.size}>{(value) => `${value.w} × ${value.h} ${s.tiles}`}</Value>,
            },
            { label: s.sellPrice, value: <SellPrice field={entity.sellPrice} /> },
          ])}
        />
      );
      if (entity.sellPrice.value !== null) {
        lead.push(sells(entity.sellPrice.value));
      }
      groups = [
        {
          title: s.details,
          rows: [
            { label: s.category, value: category },
            ...(ownSet
              ? [{ label: s.set, value: <EntityLink entity={ownSet} /> }]
              : entity.setTheme.value
                ? [{ label: s.set, value: <Value field={entity.setTheme} /> }]
                : []),
            {
              label: s.size,
              value: <Value field={entity.size}>{(value) => `${value.w} × ${value.h} ${s.tiles}`}</Value>,
            },
            ...listingRow(),
            { label: s.sellPrice, value: <SellPrice field={entity.sellPrice} /> },
            ...added,
          ],
        },
        {
          title: s.crafting,
          rows: recipes.map((recipe) => ({
            label: t("kinds.recipe"),
            value: <EntityLink entity={recipe} />,
          })),
        },
      ];
      const folded = crafting.some(({ recipe }) => isInspoCard(recipe));
      if (crafting.length > 0) sections.push({
        id: folded ? CRAFT_SECTION_ID : "get",
        title: folded ? s.craftIt : s.acquisition.furniture,
        tone: "furniture",
        body:
          crafting.map(({ recipe, materials }) => isInspoCard(recipe) ? (
                <Fragment key={recipe.id}>
                  <SubHeading>{localize(recipe.name, locale)}</SubHeading>
                  {localize(recipe.description, locale) && (
                    <Para>{localize(recipe.description, locale)}</Para>
                  )}
                  {materials.items.length > 0 ? (
                    <MaterialsTable materials={materials} head={[s.material, s.quantity]} />
                  ) : (
                    quiet(s.noMaterials)
                  )}
                  {recipe.outputQty > 1 && (
                    <p className="mt-2.5 text-small">
                      <span className="font-extrabold">{s.makes}:</span> ×{recipe.outputQty}
                    </p>
                  )}
                  <p className="mt-2.5 text-small">
                    <span className="font-extrabold">{s.learnedFrom}:</span>{" "}
                    {recipe.unlock.value === null && cardSource(recipe) ? (
                      localize(cardSource(recipe)?.value, locale)
                    ) : (
                      <LocalizedField field={recipe.unlock} />
                    )}
                  </p>
                  {(recipe.extra ?? [])
                    .filter((row) => row.label.eng !== OBTAINED_ROW)
                    .map((row, at) => (
                      <p key={at} className="mt-1.5 text-small">
                        <span className="font-extrabold">{localize(row.label, locale)}:</span>{" "}
                        <span lang={english(row.value) ? "en" : undefined}>{localize(row.value, locale)}</span>
                      </p>
                    ))}
                  {localize(recipe.notes, locale) && (
                    <div className="mt-3">
                      {asWritten(recipe.notes, <Markdown>{localize(recipe.notes, locale)}</Markdown>)}
                    </div>
                  )}
                </Fragment>
              ) : (
                <Fragment key={recipe.id}>
                  <SubHeading>
                    <EntityLink entity={recipe} />
                  </SubHeading>
                  {materials.items.length > 0 ? (
                    <MaterialsTable materials={materials} head={[s.material, s.quantity]} />
                  ) : (
                    quiet(s.noMaterials)
                  )}
                  <p className="mt-2.5 text-small">
                    <span className="font-extrabold">{s.learnedFrom}:</span>{" "}
                    <LocalizedField field={recipe.unlock} />
                  </p>
                </Fragment>
              )),
      });
      break;
    }

    case "recipe": {
      const [output, materials] = await Promise.all([
        entity.output ? resolveRef(entity.output) : Promise.resolve(null),
        resolveMaterials(entity.materials),
      ]);
      const dish = isDish(entity) ? (entity.dish ?? null) : null;
      const [cookingGuide, cookingTable] = dish
        ? await Promise.all([getGuide(COOKING_TABLE), getDataTable(COOKING_TABLE)])
        : [null, null];
      const source = (entity.extra ?? []).find((row) => row.label.eng === OBTAINED_ROW);
      const tastes = (Array.isArray(entity.taste) ? entity.taste : []).filter((each) => each in s.tastes);
      const slots = dish ? dish.slots.map((slot) => localize(slot.label, locale)) : [];
      const cookware = dish ? localize(dish.cookware, locale) : "";
      const slotList = new Intl.ListFormat(HTML_LANG[locale], { type: "conjunction" }).format(slots);
      lead.push(
        dish
          ? slots.length === 0
            ? t.rich("detail.lead.dishPlain", { ...rich, name })
            : cookware
              ? t.rich("detail.lead.dishIn", { ...rich, name, slots: slotList, cookware })
              : t.rich("detail.lead.dish", { ...rich, name, slots: slotList })
          : output
            ? t.rich("detail.lead.recipe", { ...rich, name, output: () => <EntityLink entity={output} /> })
            : t.rich("detail.lead.recipePlain", { ...rich, name }),
      );
      if (dish) {
        lead.push(...(await dishSentences(dish, locale as Locale)));
        shown = shown.filter((relation) => relation !== "cookedWith");
      }
      const result: FormulaPart = output
        ? entityPart(output, locale as Locale, entity.outputQty)
        : { key: entity.id, label: name, art: artSource(entity) };
      const station = (entity.extra ?? []).find((row) => row.label.eng === COOKED_IN_ROW);
      if ((dish && dish.slots.length > 0) || materials.items.length > 0) {
        inLead.add(s.makes);
        inLead.add(s.materialCount);
        const ingredients = (entity.extra ?? []).find((row) => row.label.eng === INGREDIENTS_ROW);
        if (ingredients) inLead.add(localize(ingredients.label, locale));
      }
      if (dish && dish.slots.length > 0) {
        leadBlock = (
          <Formula
            label={t("detail.formula", { name })}
            makes={s.makes}
            inputs={dish.slots.map((slot, at) => {
              const only = slot.options.length === 1 ? slot.options[0] : null;
              const fit = slot.options[0]?.fits[0];
              return {
                key: `slot-${at}`,
                label: localize(slot.label, locale),
                art: fit ? artSource(fit) : undefined,
                href: only?.classKey ? classHref(only.classKey) : undefined,
                qty: slot.qty,
              };
            })}
            output={{ key: entity.id, label: name, art: artSource(entity) }}
          >
            <FactStrip
              bare
              facts={leadFacts([
                ...(station
                  ? [{ label: localize(station.label, locale), value: localize(station.value, locale) }]
                  : cookware
                    ? [{ label: s.cookedIn, value: cookware }]
                    : []),
                ...dishPriceRows(dish, s.sellPrice, (values) => t("dish.topPrice", values), (value) =>
                  format.number(value),
                ),
              ])}
            />
          </Formula>
        );
      } else if (materials.items.length > 0) {
        leadBlock = (
          <Formula
            label={t("detail.formula", { name })}
            makes={s.makes}
            inputs={materials.items.map((item) => entityPart(item, locale as Locale, materials.qty[item.id]))}
            output={result}
          >
            <FactStrip
              bare
              facts={leadFacts([
                {
                  label: s.learnedFrom,
                  value:
                    entity.unlock.value !== null ? (
                      <LocalizedField field={entity.unlock} />
                    ) : source ? (
                      localize(source.value, locale)
                    ) : (
                      <UnknownSlip />
                    ),
                },
              ])}
            />
          </Formula>
        );
      }
      groups = [
        {
          title: s.details,
          rows: [
            { label: s.type, value: <TypeWord entity={entity} /> },
            ...(output
              ? [
                  {
                    label: s.makes,
                    value: (
                      <>
                        <EntityLink entity={output} />
                        {entity.outputQty > 1 && <span className="font-extrabold"> ×{entity.outputQty}</span>}
                      </>
                    ),
                  },
                ]
              : []),
            ...(materials.items.length > 0 || output
              ? [{ label: s.materialCount, value: materials.items.length }]
              : []),
            ...added,
            ...dishPriceRows(dish, s.sellPrice, (values) => t("dish.topPrice", values), (value) =>
              format.number(value),
            ),
            ...(tastes.length > 0
              ? [{ label: s.taste, value: joinList(locale as Locale, tastes.map((each) => s.tastes[each])) }]
              : []),
          ],
        },
      ];
      sections.push(
        ...(materials.items.length === 0 && output && !dish
          ? [
              {
                id: "materials",
                title: s.materialCount,
                tone: "recipes" as const,
                body: quiet(s.noMaterials),
              },
            ]
          : []),
        ...(output && materials.items.length === 0
          ? [
              {
                id: "makes",
                title: s.makes,
                tone: "furniture" as const,
                body: <RelRow entities={[output]} qty={{ [output.id]: entity.outputQty }} />,
              },
            ]
          : []),
        ...(dish
          ? [
              {
                id: "ingredients",
                title: t("dish.ingredientsTitle", { name }),
                tone: "recipes" as const,
                body: <DishIngredients dish={dish} locale={locale as Locale} />,
              },
              {
                id: "related",
                title: t("dish.relatedTitle", { name }),
                tone: "recipes" as const,
                body: (
                  <>
                    <DishLinks entities={dish.related} locale={locale as Locale} />
                    <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
                      {cookingGuide && (
                        <Link href={`/guides/${cookingGuide.slug}`} className="link font-extrabold">
                          {localize(cookingGuide.name, locale)}
                        </Link>
                      )}
                      <Link href="/tools/recipe-finder" className="link font-extrabold">
                        {t("recipeFinder.title")}
                      </Link>
                      {cookingTable && (
                        <Link href={`/data/${COOKING_TABLE}`} className="link font-extrabold">
                          {localize(cookingTable.title, locale)}
                        </Link>
                      )}
                    </p>
                  </>
                ),
              },
            ]
          : materials.items.length === 0 && (entity.unlock.value !== null || source)
            ? [
                {
                  id: "learn",
                  title: s.learnedFrom,
                  tone: "gallery" as const,
                  body: (
                    <Para>
                      {entity.unlock.value !== null ? (
                        <LocalizedField field={entity.unlock} />
                      ) : (
                        localize(source?.value, locale)
                      )}
                    </Para>
                  ),
                },
              ]
            : []),
      );
      break;
    }

    case "planetoid": {
      const critters = linked("spawnsHere");
      const living: Group[] = [
        ...CRITTER_GROUPS.map((category) => ({
          key: category,
          title: s[`${category}Group`],
          entities: critters.filter((e) => e.kind === "critter" && e.category === category),
        })),
        { key: "forage", title: t("kindsPlural.forage"), entities: linked("foundHere") },
      ].filter((group) => group.entities.length > 0);
      const total = living.reduce((sum, group) => sum + group.entities.length, 0);
      const home = isStartingPlanet(entity);
      const reachKnown = entity.unlock.value !== null;
      hasUnknown = !home && !reachKnown;
      const hasBiome = entity.biome !== "unknown";
      if (hasBiome) chips.push(<Tag key="biome">{t(`biome.${entity.biome}`)}</Tag>);
      const terrain = extraByLabel.get(TERRAIN_ROW);
      const fruit = extraByLabel.get(FRUIT_ROW);
      lead.push(
        terrain && fruit
          ? t.rich("detail.lead.planetoidTerrain", {
              ...rich,
              name,
              terrain: localize(terrain.value, locale),
              fruit: localize(fruit.value, locale),
            })
          : hasBiome
            ? t.rich("detail.lead.planetoid", {
                ...rich,
                name,
                biome: t(`biome.${entity.biome}`).toLowerCase(),
              })
            : t.rich("detail.lead.planetoidPlain", { ...rich, name }),
      );
      if (home) lead.push(t("detail.lead.planetoidStart"));
      else if (total > 0 && !(terrain && fruit)) lead.push(t("detail.lead.lives", { count: total }));
      groups = [
        {
          title: s.details,
          rows: [
            { label: s.type, value: <TypeWord entity={entity} /> },
            ...(hasBiome ? [{ label: s.biome, value: t(`biome.${entity.biome}`) }] : []),
            ...(!home && !reachKnown ? [{ label: s.acquisition.planetoid, value: <UnknownSlip /> }] : []),
            ...added,
          ],
        },
        {
          title: s.livesTitle,
          rows: living.map((group) => ({ label: group.title, value: group.entities.length })),
        },
      ];
      if (!home && reachKnown) {
        sections.push({
          id: "reach",
          title: s.acquisition.planetoid,
          tone: "starsea",
          body: (
            <Para>
              <LocalizedField field={entity.unlock} />
            </Para>
          ),
        });
      }
      sections.push({
        id: "lives",
        title: s.livesTitle,
        tone: "gallery",
        body:
          living.length === 0
            ? quiet(s.nothingLives)
            : living.map((group) => (
                <Fragment key={group.key}>
                  <SubHeading count={group.entities.length}>{group.title}</SubHeading>
                  <RelRow entities={group.entities.slice(0, LIVING_PREVIEW)} />
                  {group.entities.length > LIVING_PREVIEW && (
                    <p className="mt-2.5">
                      <Link
                        href={`/gallery?planet=${encodeURIComponent(entity.id)}&type=${omnidexTabForType(group.key)}`}
                        className="link inline-flex min-h-11 items-center font-extrabold"
                      >
                        {t("detail.seeAllLiving", { count: group.entities.length, group: group.key, place: name })}
                      </Link>
                    </p>
                  )}
                </Fragment>
              )),
      });
      break;
    }
  }

  if (entity.kind === "crop" || entity.kind === "forage" || entity.kind === "item") {
    const classes = ingredientClasses(entity);
    const grade = entity.cookingGrade ? rarityTier(entity.cookingGrade) : null;
    if (classes.length > 0 && groups.length > 0) {
      groups[0].rows.push({
        label: s.countsAs,
        value: (
          <>
            {joinList(
              locale as Locale,
              classes.map((each) => (
                <Link key={each.key} href={classHref(each.key)} className="link">
                  {localize(each.name, locale)}
                </Link>
              )),
            )}
            {grade && ` · ${t(`common.tiers.${grade}`)}`}
          </>
        ),
      });
    }
    const dishes = await resolveRefs(entity.cooksInto ?? []);
    if (dishes.length > 0) {
      sections.push({
        id: "cooks-into",
        title: t("relation.cooksInto"),
        tone: "recipes",
        body: <DishLinks entities={dishes} locale={locale as Locale} />,
      });
    }
  }
  const onIslets = linked("onIslets");
  const namesIslets = entity.kind === "critter";
  const infoboxEnglish = new Set((entity.extra ?? []).map((row) => row.label.eng ?? ""));
  const mentions = ownMentions
    .filter((mention) => !REPEATED_ON_ENTRY.has(mention.key))
    .filter((mention) => {
      const twins = INFOBOX_TWINS[`${mention.key}/${mention.section.id}`];
      return !twins || !twins.every((label) => infoboxEnglish.has(label));
    })
    .filter((mention) => !(mention.key === COOKING_TABLE && isDish(entity)))
    .flatMap((mention) => {
      if (mention.key !== "islets" || namesIslets) return [mention];
      const rows = rowsWithoutPage(mention.rows, [...onIslets, ...linked("encounterAt")]);
      return rows.length > 0 ? [{ ...mention, rows }] : [];
    });
  const isletRows = mentions.filter((mention) => mention.key === "islets").flatMap((mention) => mention.rows);
  const setMentions = mentions.filter((mention) => SET_TABLES.has(mention.key));
  if (setMentions.length > 0) {
    shown = shown.filter((relation) => relation !== "partOf");
    mentions.splice(0, mentions.length, ...mentions.filter((mention) => !SET_TABLES.has(mention.key)));
    const setRows = setMentions.flatMap((mention) => mention.rows.map((row) => ({ mention, row })));
    const pieceRefs = setRows.flatMap(({ row }) =>
      (Array.isArray(row.pieces) ? row.pieces : []).flatMap((item) =>
        item.ref && item.ref !== entity.id ? [{ kind: item.ref.split(".")[0] as Entity["kind"], id: item.ref }] : [],
      ),
    );
    const pieceById = new Map((await resolveRefs(pieceRefs)).map((piece) => [piece.id, piece]));
    setRows.forEach(({ mention, row }, at) => {
      const kind = mention.key === "outfit-sets" ? "outfit-set" : "furniture-set";
      const setName = row.set && typeof row.set === "object" && !Array.isArray(row.set) ? row.set : undefined;
      const title = t("detail.setSection", { set: localize(setName, locale) });
      const page = setPage(linked("partOf"), kind, setName?.eng, setRows.length === 1);
      const items = Array.isArray(row.pieces) ? row.pieces : [];
      const others = items.flatMap((item) => (item.ref ? (pieceById.get(item.ref) ?? []) : []));
      const worn = items.flatMap((item) => clothingNumber(item.ref) ?? []);
      sections.push({
        id: at === 0 ? "set" : `set-${at + 1}`,
        title,
        heading: page ? (
          <Link href={entityHref(page)} className="link text-ink! decoration-section-bright">
            {title}
          </Link>
        ) : undefined,
        tone: KIND_SEGMENT[kind],
        body: (
          <>
            {others.length > 0 && <RelRow entities={others} />}
            {kind === "outfit-set" && worn.length > 0 && (
              <p className="mt-3 text-small">
                <Link href={studioHref(worn)} className="link inline-flex min-h-11 items-center font-extrabold">
                  {t("studio.seeSet")}
                </Link>
              </p>
            )}
          </>
        ),
      });
    });
  }
  for (const relation of shown) {
    const entities =
      relation === "onIslets" && namesIslets
        ? isletsWithoutRow(onIslets, isletRows)
        : linked(relation);
    if (entities.length === 0) continue;
    const classes = relation === "cookedWith" ? groupByClass(entities) : [];
    sections.push({
      id: `rel-${relation}`,
      title: t(`relation.${relation}`),
      tone: relation === "partOf" ? KIND_SEGMENT[entities[0].kind] : RELATION_TONE[relation],
      body:
        classes.length > 1 ? (
          classes.map((group) => (
            <Fragment key={group.key}>
              <SubHeading count={group.creatures.length}>
                <Link href={classHref(group.key)} className="link">
                  {localize(group.name, locale)}
                </Link>
              </SubHeading>
              <RelRow entities={group.creatures} />
            </Fragment>
          ))
        ) : (
          <RelRow entities={entities} />
        ),
    });
  }
  const routine =
    entity.kind === "neighbor" ? await getDataTable("neighbor-routines") : null;
  const ownRoutine = routine?.sections.find(
    (section) => section.id === `neighbor-${entity.id.split(".")[1]}`,
  );
  if (routine && ownRoutine) {
    mentions.unshift({
      key: "neighbor-routines",
      title: routine.title,
      section: { id: ownRoutine.id, title: entity.name, columns: ownRoutine.columns },
      rows: ownRoutine.rows,
    });
  }
  if (mentions.length > 0) {
    const named = await resolveRefs(
      mentions.flatMap((mention) =>
        rowRefs(mention.rows).map((id) => ({ kind: id.split(".")[0] as Entity["kind"], id })),
      ),
    );
    const byId = new Map<string, Entity>(named.map((other) => [other.id, other]));
    const byName = new Map<string, Entity>();
    if (mentions.some((mention) => mention.key === "neighbor-requests")) {
      const requestable = await Promise.all(REQUESTED_KINDS.map((kind) => listEntities(kind)));
      for (const other of requestable.flat()) {
        const plain = (other.name.eng ?? "").toLowerCase();
        if (plain && !byName.has(plain)) byName.set(plain, other);
        byId.set(other.id, other);
      }
    }
    const ctx: DataPartContext = {
      entity,
      locale: locale as Locale,
      lookup: (id) => byId.get(id),
      named: (englishName) => byName.get(englishName),
      sets: linked("partOf"),
      islets: onIslets,
      number: new Intl.NumberFormat(HTML_LANG[locale as Locale]),
      words: {
        anyTime: t("data.anyTime"),
        chapter: (n) => t("data.chapter", { n }),
        seeSet: t("studio.seeSet"),
      },
    };
    const tables = new Map<string, DataMention[]>();
    for (const mention of mentions) {
      const group = BOND_QUEST_TABLES.has(mention.key) ? BOND_QUESTS_ANCHOR : mention.key;
      tables.set(group, [...(tables.get(group) ?? []), mention]);
    }
    const oneRow: { key: string; title: string; href?: string; mentions: DataMention[] }[] = [];
    const tableTitle = (key: string, parts: DataMention[]) =>
      isEntryTitle(key) ? t(`data.entryTitle.${key}`) : localize(parts[0].title, locale);
    for (const [key, parts] of tables) {
      if (key !== BOND_QUESTS_ANCHOR && parts.every((part) => isOneRow(part, entity))) {
        const shop =
          key === SHOP_TABLE && parts.length === 1
            ? allShops.find((each) => each.stock && parts[0].section.id.startsWith(each.stock.prefix))
            : undefined;
        oneRow.push(
          shop
            ? { key, title: localize(shop.name, locale), href: entityHref(shop), mentions: parts }
            : { key, title: tableTitle(key, parts), mentions: parts },
        );
        continue;
      }
      if (key === BOND_QUESTS_ANCHOR) {
        sections.push({
          id: BOND_QUESTS_ANCHOR,
          title: t("bondQuests.title"),
          tone: "neighbors",
          body: (
            <DataParts
              mentions={parts}
              ctx={ctx}
              more={() => t("data.seeTable")}
              intro={
                <p className="mb-2 max-w-measure text-small text-muted">
                  {t("bondQuests.intro", { name })}
                  {tables.has("neighbor-homes") && (
                    <>
                      {" "}
                      <a href="#data-neighbor-homes" className="link">
                        {t("bondQuests.homes")}
                      </a>
                    </>
                  )}
                </p>
              }
            />
          ),
        });
        continue;
      }
      sections.push({
        id: `data-${key}`,
        title: tableTitle(key, parts),
        tone: KIND_SEGMENT[entity.kind],
        body: <DataParts mentions={parts} ctx={ctx} more={() => t("data.seeTable")} />,
      });
    }
    for (const group of oneRow) for (const row of INFOBOX_COVERED_BY[group.key] ?? []) hiddenRows.add(row);
    if (oneRow.length > 0) {
      sections.push({
        id: "extras",
        title: s.extras,
        tone: KIND_SEGMENT[entity.kind],
        body: <OneRowFacts groups={oneRow} ctx={ctx} omit={leadColumns} />,
      });
    }
  }
  if (notes) {
    const written = splitSections(notes);
    if (written.intro) {
      sections.push({
        id: "notes",
        title: s.notes,
        tone: KIND_SEGMENT[entity.kind],
        body: asWritten(entity.notes, <Markdown>{written.intro}</Markdown>),
      });
    }
    const taken = new Set(sections.map((section) => section.id));
    for (const section of written.sections) {
      let id = section.id;
      for (let n = 2; taken.has(id); n++) id = `${section.id}-${n}`;
      taken.add(id);
      sections.push({
        id,
        title: section.title,
        tone: KIND_SEGMENT[entity.kind],
        body: section.body ? asWritten(entity.notes, <Markdown>{section.body}</Markdown>) : null,
      });
    }
  }

  const infoGroups = groups
    .map((group) => ({
      ...group,
      rows: group.rows.filter((row) => !inLead.has(row.label) && !(row.eng && hiddenRows.has(row.eng))),
    }))
    .filter((group) => group.rows.length > 0);
  const leadLines = inLead.has(s.sellPrice)
    ? lead.filter((line) => typeof line !== "string" || !sellsLines.has(line))
    : lead;

  return (
    <div className="container-page">
      <Crumbs entity={entity} />
      <ArticleTabs entity={entity} />
      <article className="sheet p-3.5 sm:p-[1.625rem]">
        {entity.kind === "banner" && entity.icon && (
          <BannerArt src={entity.icon} alt={name} priority className="mb-5" />
        )}
        <div
          className={cn(
            "grid grid-cols-1 gap-x-7 gap-y-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_auto_1fr]",
            SECTION_CLASS[KIND_SEGMENT[entity.kind]],
          )}
        >
          <header className="min-w-0 max-lg:order-1 lg:col-start-1 lg:row-start-1">
            <h1 className="text-balance">{name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {chips}
              {entity.kind === "planetoid" ? (
                isStartingPlanet(entity) && <MyPlanetToggle id={entity.id} className="min-h-11 sm:min-h-9" />
              ) : (
                !UNFOUND_SEGMENTS.includes(entitySegment(entity)) && (
                  <FoundToggle variant="pill" id={entity.id} kind={entity.kind} name={name} className="min-h-11 text-small sm:min-h-9" />
                )
              )}
              <SharePage title={name} />
            </div>
            <EntityNumbers entity={entity} />
            {entity.kind === "critter" && <BiggestCatch creature={entity.id} />}
            {leadBlock && <div className="mt-4">{leadBlock}</div>}
          </header>

          <div className="max-lg:contents lg:col-start-2 lg:row-span-3 lg:row-start-1">
            <Infobox
              entity={entity}
              groups={infoGroups}
              lead={infoLead}
              art={infoArt}
              englishNote={
                infoGroups.some((group) =>
                  group.rows.some((row) => {
                    const source = !row.translated && row.eng ? extraByLabel.get(row.eng) : undefined;
                    return source !== undefined && (english(source.label) || english(source.value));
                  }),
                )
                  ? inEnglishNote
                  : undefined
              }
              hasModel={(await getModelIndex()).has(entity.id)}
              className="max-lg:order-2"
            />
            {sections.length > 1 && (
              <Contents
                items={sections.map(({ id, title }) => ({ id, title }))}
                className="max-lg:order-4 lg:sticky lg:top-[calc(var(--spacing-header)+1.25rem)] lg:mt-4"
              />
            )}
          </div>

          <div className="min-w-0 max-lg:order-3 lg:col-start-1 lg:row-start-2">
            {leadLines.length > 0 && (
              <Para>
                {leadLines.map((sentence, index) => (
                  <Fragment key={index}>
                    {index > 0 && " "}
                    {sentence}
                  </Fragment>
                ))}
              </Para>
            )}
            {description && asWritten(entity.description, <Para>{description}</Para>)}
            {hasUnknown && <UnknownNote />}
          </div>

          <div className="min-w-0 max-lg:order-5 lg:col-start-1 lg:row-start-3">
            {sections.map((section, at) => (
              <section
                key={section.id}
                id={section.id}
                aria-labelledby={`${section.id}-title`}
                className={at > 0 ? "mt-[1.625rem]" : "lg:mt-2"}
              >
                <LeafHeading
                  id={`${section.id}-title`}
                  title={section.heading ?? section.title}
                  tone={section.tone}
                  variant="article"
                />
                {section.body}
              </section>
            ))}

            {BLUEPRINT_PIECE_KINDS.has(entity.kind) && <UsedInBlueprints piece={entity.id} name={name} />}

            <PrevNext prev={siblings.prev} next={siblings.next} />
          </div>
        </div>
      </article>
    </div>
  );
}
