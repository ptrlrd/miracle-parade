import { Hyphenated } from "@/app/components/ui/Hyphenated";
import { Fragment, type CSSProperties, type ReactNode } from "react";
import { getDataTable, getModelIndex, type DataCell, type DataMention, type DataTable } from "@/lib/data-tables";
import { linkNamed, namedEntities } from "@/lib/data-blocks";
import { tableHref } from "@/lib/table-href";
import { REPEATED_ON_ENTRY } from "@/lib/repeated-on-entry";
import { distinctList } from "@/lib/distinct-list";
import { shortSkinSource, skinBanner } from "@/lib/skin-source";
import { SEASON_GUIDE_HOME } from "@/lib/retired-tables";
import { planetSections } from "@/app/components/starsea/PlanetFacts";
import { CreatureSize } from "@/app/components/entity/CreatureSize";
import { DataSectionTable } from "@/app/components/data/DataSectionTable";
import { CurrencyTable, currencySections } from "@/app/components/shops/currency-tables";
import { ShopGlance } from "@/app/components/shops/ShopGlance";
import { ShelfRows } from "@/app/components/shops/ShelfRows";
import { ShopShelves } from "@/app/components/shops/ShopShelves";
import {
  DataParts,
  hasFacts,
  isOneRow,
  items as rowItems,
  Items,
  label as columnLabel,
  OneRowFacts,
  type DataPartContext,
  type ItemsContext,
} from "@/app/components/entity/data-sections";
import { omnidexTabForType } from "@/lib/omnidex-tabs";
import { rowRefs, shownTable } from "@/lib/data-view";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { getLocale, getMessages, getTranslations } from "next-intl/server";
import { getSiteFormatter } from "@/i18n/server-format";
import { voices, type Voice } from "@/i18n/voices";
import type { Messages } from "@/i18n/messages";
import { UsedInBlueprints } from "@/app/components/blueprints/UsedInBlueprints";
import { CreatureFound } from "@/app/components/entity/CreatureFound";
import { StarPicker } from "@/app/components/found/CreatureStars";
import { BiggestCatch } from "@/app/components/entity/BiggestCatch";
import { BannerArt } from "@/app/components/ui/BannerArt";
import { SceneArt } from "@/app/components/ui/SceneArt";
import { SetTryOn } from "./SetTryOn";
import { WhenSignedIn } from "@/app/components/account/WhenSignedIn";
import { FoundCount, FoundToggle, IsletChestToggles, SetComplete } from "@/app/components/found";
import { MyPlanetToggle } from "@/app/components/planet/MyPlanetToggle";
import { FieldValue, InEnglish, LeafHeading, Markdown, Rarity, SECTION_CLASS, Tag, type LeafTone } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import { artSource } from "@/lib/placeholder-art";
import { SpecimenArt } from "@/app/components/art/SpecimenArt";
import { entityPart, FactStrip, Formula, type Fact, type FormulaPart } from "./lead-blocks";
import { getBacklinks, getEntity, getGuide, getSiblings, listEntities, refOf, resolveRef, resolveRefs, resolveRefsInOrder } from "@/lib/api";
import type { BacklinkRelation } from "@/lib/api";
import { DEFAULT_LOCALE, HTML_LANG, type Locale } from "@/i18n/locales";
import { ArrowRight } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { dressStudioHref } from "@/lib/dress-characters";
import { dressCharacterByEntityId } from "@/lib/dress-roster";
import { splitSections } from "@/lib/markdown";
import { bannerParts } from "@/lib/banner-tables";
import { scheduleEnd } from "@/lib/banners";
import { tracksChests } from "@/lib/islet-chests";
import { homeZone, isletGalaxy, isletsWithoutRow, rowsWithoutPage, withRowRefs, zoneCell, zoneRow, zoneSection } from "@/lib/islets";
import { BOND_QUESTS_ANCHOR } from "@/lib/item-finder";
import { hostedMentions, withoutPlannerRepeats } from "@/lib/hosted-sections";
import { hyphenateGerman } from "@/lib/hyphenate-de";
import { entityHref, entitySegment, KIND_SEGMENT, ownSitePath, UNFOUND_SEGMENTS } from "@/lib/entity-links";
import { classHref, creatureClassName, groupByClass, ingredientClasses } from "@/lib/creature-class";
import { rarityTier } from "@/lib/rarity";
const COOKING_TABLE = "cooking";
import { inEnglish, localize } from "@/lib/localize";
import { parseStarPrices, STAR_PRICES } from "@/lib/profit";
import { DOUGH_ICON } from "@/lib/site";
import { ACHIEVEMENTS_TABLE, groupAchievements } from "@/lib/achievements";
import { getEntityMentions } from "@/lib/name-mentions";
import { triviaHref, TRIVIA_HREF, TRIVIA_TABLE } from "@/lib/trivia";
import { piecesBySource, setPage, setTotals } from "@/lib/sets";
import { comesForMeals, SHARED_MEALS_HREF } from "@/lib/shared-meals";
import { known } from "@/lib/known-facts";
import { CROP_GRADES_TABLE, gradeMention, seedListings } from "@/lib/crop-seeds";
import { isCrop } from "@/lib/crops";
import { articleFor, getWhere, isletMapHref, whereRefs, whereRole, type WhereRole } from "@/lib/where";
import { counted } from "@/lib/plural";
import { listingsFromMentions, listingsFromTable, purchaseTerms, sellsForNeighbors, type ShopListing } from "@/lib/shop-listing";
import { clothingNumber, STUDIO_PATH, studioHref } from "@/lib/character";
import { sceneOf, withSetIcon } from "@/lib/set-art";
import { shelvesFor, shopShelves, stockSummary } from "@/lib/shop-stock";
import { sizeText, unbroken } from "@/lib/size-text";
import { ENTITY_KINDS, GALAXIES, SEASONS, WEATHERS } from "@/types/game-data";
import type {
  Critter,
  CritterCategory,
  DishDetails,
  Entity,
  EntityRef,
  Field,
  Furniture,
  HourRange,
  Localized,
  Planetoid,
  Recipe,
  RecipeMaterial,
  Season,
  TagId,
  Weather,
} from "@/types/game-data";
import {
  ArticleTabs,
  OnThisPage,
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
  RelTile,
  SeasonChips,
  SeasonWords,
  SubHeading,
  TimeWords,
  WeatherChips,
  WeatherWords,
  hourRange,
  joinList,
  useClassedTypeLabel,
  type InfoGroup,
  type InfoRow,
  PreviewBody,
} from "./sections";
import { isDish, shopOffer } from "./metadata";
import { DishFills, DishIngredients, DishLinks } from "./dish";
import { DyeAreas, DyeColors, DyeingFacts, type DyeingFact } from "./DyeColors";
import { CraftPlan } from "./CraftPlan";
import { DoughAmount } from "./DoughAmount";
import { CreatureRows, FactRows } from "./FactRows";
import { DishesByType, DishFactRows, SameEffectRows } from "./DishRows";
import { DoughEarners } from "./DoughEarners";
import { EarnRows } from "./EarnRows";
import { earning } from "./earning";
import { FeastHow } from "./FeastDishes";
import { FoundInZones, PlacesFact, UnnamedIslets } from "./FoundOn";
import { GiftRows } from "./GiftRows";
import { NeighborCard } from "./NeighborCard";
import { NAMED_ISLETS, ORE_SENTENCES, oreSentences } from "./ore-sentences";
import { requestBlock } from "./request-block";
import { sayLine } from "./LeadLines";
import {
  composterLines,
  exactLead,
  rackLines,
  fruitLines,
  gradeLines,
  ingredientSources,
  isWardrobePiece,
  placedLines,
  plainForageLines,
  seedOriginLines,
  treeOf,
  writtenDetails,
} from "./source-lines";
import { allMaterials, FamilyRows, familyTraits, materialText, PieceRows, pieceTerms, type FamilyTrait } from "./piece-table";
import { Spoken } from "./Spoken";
import { loadCurrencyTerms, loadPoolTerms, PoolTermsBody, QualityRows, TermLines } from "./term-sections";
import { VignetteFits } from "./VignetteFits";
import { WhatToMake } from "./WhatToMake";
import { isletMapSection, puzzleSteps } from "@/app/components/islet-map/islet-map-section";
import { seasonEndSentence, seasonSentence } from "./season-sentence";
import { YearStrip } from "./YearStrip";
import { creatureSketches, sameShadow, shadowGroup, whileThere } from "@/lib/creature-index";
import { dishesByType, dishIndex, sameEffect } from "@/lib/dish-index";
import { doughTracks, gradeRanges, topSellers } from "@/lib/dough-earners";
import { foundZones } from "@/lib/islet-places";
import { isletOpening, namedSpecialties, tierChances } from "@/lib/islet-specialties";
import { whatToMake } from "@/lib/what-to-make";
import { creatureGroups, creatureRow } from "@/lib/islet-creatures";
import { isCut } from "@/lib/cutoff";
import { byChefThenName, feastDishes, feastPage } from "@/lib/feast-dishes";
import { countsFor, furnitureRequest, furnitureRequests, requestAnchor, REQUESTS_TABLE } from "@/lib/furniture-request";
import { oreLead } from "@/lib/ore-lead";
import { fromSameSource, furnitureSketches, setCost, similarFurniture, type FurnitureSketch, type SetCost, type WayToGet } from "@/lib/furniture-index";
import { dyeAreas, dyeParts, hasDyeCode } from "@/lib/dye-colors";
import { dishTags, giftMatches, giftTags } from "@/lib/gift-match";
import { habits } from "@/lib/routine-now";
import { CHEST_REWARD_KINDS, chestRewards } from "@/lib/chest-rewards";
import { cropHarvest } from "@/lib/crop-harvest";
import { seasonEndingNow, seasonRunsNow } from "@/lib/season-now";
import { fittingVignettes } from "@/lib/vignette-fit";
import { VIGNETTES_TABLE } from "@/lib/vignettes";
import { YIELD_SECTION, yieldGap } from "@/lib/yield-steps";
import { boxContents } from "@/lib/box-contents";
import { clothingSketches, goesWith, sameType } from "@/lib/clothing-index";
import { grownFrom, regularPlant, withItemRefs } from "@/lib/item-cards";
import { exactSource } from "@/lib/exact-source";
import { familyOf, furnitureGroups, pairOf } from "@/lib/furniture-families";
import type { LeadLine, SaidLine } from "@/lib/lead-line";
import { allSources, sourceLabels } from "@/lib/piece-terms";
import { materialSource } from "@/lib/material-sources";
import { pieceNoun } from "@/lib/piece-noun";
import { DETAILS_ROW, EXTRA_COPIES_ROW, MEETING_ROW, rowOf, WORKED_ROW } from "@/lib/source-details";
import { meetingsOf } from "@/lib/meetings";
import { namesFinishedLevel, seedGrowth, seedUnlockLevel } from "@/lib/seed-facts";
import { firstSource, shortSource, sourceHref } from "@/lib/source-names";
import { linkFruit } from "@/lib/shaken-fruit";
import { meetsOnYourPlanet, woodSentence } from "./lead-facts";
import { dishSentences } from "./dish-data";
import { dishCookingSections } from "./DishCooking";
import { dishCooking } from "@/lib/dish-cooking";
import { mergeSlots } from "@/lib/dish-slots";
import { CRAFT_SECTION_ID, isInspoCard } from "@/lib/inspo";
import { materialsWorth } from "@/lib/crafting-cost";
import { loadSkinRewards, loadToolSkinGroups } from "@/lib/tool-skins";
import { detailStrings } from "./strings";
import { currencyFacts, gameInfo } from "./game-info";
import { giftNotes } from "./gift-notes";
import { GiftTastesBox } from "./GiftTastes";
import { RoutineNow } from "./RoutineNow";
import { QuestChoiceTile, QuestTileRow } from "./QuestTiles";
import { giftPlanHref } from "@/lib/gift-plan";
import { tasteTag } from "@/lib/gift-tastes";
import { hasItemList, tagPool, tagThing } from "@/lib/taste-chips";
import { tagDictionary, tagHref, tagsOf } from "@/lib/tags";
import { EntityNumbers } from "./EntityNumbers";
import { SharePage } from "@/app/components/share/SharePage";
import { DropRows, GrowsHere, MinedHere, Names, ShakenRows, ShowOnMap, TreeRows, WhereCard } from "./WhereItGrows";

interface Materials {
  items: Entity[];
  qty: Record<string, number>;
  worth: number | null;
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
  return { items, qty, worth: materialsWorth(list, resolved) };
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
  jump?: string;
  heading?: ReactNode;
  tone: LeafTone;
  body: ReactNode;
  beside?: string;
}

const ISLET_MAP = "map";

function uniqueRefs(landmarks: readonly { entity?: EntityRef }[]): EntityRef[] {
  return [...new Map(landmarks.flatMap(({ entity }) => (entity ? [[entity.id, entity] as const] : []))).values()];
}

const STARTING_PLANET_ROW = "Starting planet";
const isStartingPlanet = (entity: Entity) =>
  (entity.extra ?? []).some((row) => row.label.eng === STARTING_PLANET_ROW);
const longestWord = (name: string) =>
  /[\u3000-\u9fff\uac00-\ud7af]/.test(name) ? 1 : Math.max(1, ...name.split(/[\s-]+/).map((word) => [...word].length));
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
const OBTAINED_ROW = "Obtained from";
const TAG_ROWS: ReadonlySet<string> = new Set(["Color", "Material", "Style"]);
const ALSO_TASTE_ROWS: ReadonlySet<string> = new Set(["Also likes", "Also dislikes"]);
const MAX_SOLD_LINES = 2;
const HOW_TO_GET_ROW = "How to get";
const HOW_TO_GROW_ROW = "How to grow";
const GROWS_ON_ROW = "Grows on";
const SET_ROW = "Set";
const DEFAULT_UNLOCKED_ROW = "Default unlocked";
const TERRAIN_ROW = "Terrain";
const FRUIT_ROW = "Signature fruit";
const SPENT_ROW = "Where you spend it";
const POOL_TABLE = "starsea-call-pools";
const EARNED_ROW = "Where you get it";
const CRAFTING_SOURCE = "crafting";
const SHOP_PRICE_ROW = "Shop price";
const SKINS_ROW = "Skins";
const SKIN_OF_ROW = "Skin of";
const STRIP_MIN = 2;
const STRIP_NAMED = 2;
const DIRECT_COLUMN = "duplicate";
const BASE_STRENGTH_ROW = "Base Strength";
const SEASON_TABLE = "season-of-snowfall";
const DOUGH_SLUG = "dough";
const SEASON_ZONE = "season-of-snowfall-h84";
const GALAXY_TABLE = "galaxy-comparison";

function isLocalizedCell(cell: DataCell | undefined): cell is Localized {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell);
}

type Offer = ReturnType<typeof shopOffer> & { page: Entity | null };
const COOKED_IN_ROW = "Cooked in";
const EFFECTS_ROW = "Effects";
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
): { label: string; value: ReactNode; icon: "coin" }[] {
  const range = dish?.sellPriceRange;
  if (!range || range.min === null || range.max === null) return [];
  const amount = range.min === range.max ? number(range.min) : `${number(range.min)}–${number(range.max)}`;
  const bonus = dish?.sellPriceBonus ?? 0;
  const raised = (value: number) => number(Math.floor((value * (100 + bonus)) / 100));
  return [
    {
      label,
      icon: "coin" as const,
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
  return <p className="prose-links mb-3 max-w-measure text-base leading-[1.6] sm:text-lead">{children}</p>;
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
  return (
    <ul className="max-w-[35rem]">
      {planetoids.map((planetoid) => (
        <li
          key={planetoid.id}
          className="border-b border-line py-2 first:pt-0 last:border-b-0"
        >
          <div className="font-display font-extrabold">
            <EntityLink entity={planetoid} icon />
          </div>
          {(planetoid.biome !== "unknown" || planetoid.unlock.value !== null) && (
            <dl className="mt-0.5 flex flex-wrap gap-x-4 gap-y-0.5 text-small">
              {planetoid.biome !== "unknown" && (
                <div className="flex gap-1.5">
                  <dt className="font-extrabold text-muted">{head[1]}</dt>
                  <dd>{biomeLabel(planetoid)}</dd>
                </div>
              )}
              {planetoid.unlock.value !== null && (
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
          className="flex items-center justify-between gap-3 border-b border-line py-1.5 first:pt-0 last:border-b-0"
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
        <div key={row.label} className={`col-span-full grid grid-cols-subgrid ${at > 0 ? "border-t border-line" : ""}`}>
          <dt className="min-w-0 py-1.5 font-extrabold text-muted hyphens-auto [overflow-wrap:anywhere]"><Hyphenated>{row.label}</Hyphenated></dt>
          <dd className="tap-links py-1.5">{row.value}</dd>
        </div>
      ))}
    </dl>
  );
}

const saysMore = (place: Planetoid) => place.biome !== "unknown" || place.unlock.value !== null;

const SIZE_TABLE = "creature-sizes";
const MORS_SLUG = "mors";
const HAIR_DYE_HREF = "/tools/flower-breeding#hair-dye";
const SET_TABLES: ReadonlySet<string> = new Set(["furniture-sets", "outfit-sets"]);
const GROWN_FROM_ROW = "Grown from";
const GRADE_ROW = "Grade";
const CROP_NAME_ROW = "Crop";
const SEED_PRICE_ROW = "Seed price";
const MARKET_OMIT: Readonly<Record<string, ReadonlySet<string>>> = { "greenmarket-crops": new Set(["base"]) };
const OTHER_GRADES_ROW = "Other grades (sell price)";
const DYEING_ROW = "Dyeing";
const DYE_COLORS_ROW = "Dye areas and colors";
const DYEING_TABLE = "furniture-dyeing";
const DYEING_HOME = "/furniture#dyeing";

const DYE_NAME = "Color Can";

function lowerFirst(text: string, locale: Locale): string {
  return text.slice(0, 1).toLocaleLowerCase(HTML_LANG[locale]) + text.slice(1);
}

async function dyeRules(): Promise<Map<string, Localized>> {
  const table = await getDataTable(DYEING_TABLE).catch(() => null);
  const rows = table?.sections.find((section) => section.id === "how-it-works")?.rows ?? [];
  return new Map(
    rows.flatMap(({ topic, rule }) => (isLocalizedCell(topic) && isLocalizedCell(rule) ? [[topic.eng ?? "", rule] as const] : [])),
  );
}
const REGROWS_ROW = "Regrows after harvest";
const GROW_ROWS = [GROWN_FROM_ROW, SEED_PRICE_ROW, "Growth"];
const SOURCE_TREE_ROWS = ["Grows on", "Picked from", "Dropped by"];
const FORAGE_TYPE_ROW = "Type";
const GROWTH_TABLE = "growth-stages";
const DEPOSITS_SECTION = "stone-deposits";
const CHOPPING_SECTION = "chopping";
const SHAKING_SECTION = "drops/tree-shaking";
const SHAKING_ROW = "Shaking drops";
const FRUIT_KINDS = ["crop", "forage", "item", "currency"] as const;
const SEED_SECTION = "crop-grades/crops";
const WHERE_SECTIONS: ReadonlySet<string> = new Set([
  `${GROWTH_TABLE}/trees`,
  `${GROWTH_TABLE}/${CHOPPING_SECTION}`,
  `drops/${DEPOSITS_SECTION}`,
]);
const STARSEA_PLACE = "planetoid.starsea";
const HABITAT_ROW = "Habitat";
const CATCHING_TABLE = "catching";
const SKILLS_TABLE = "voyage-companions";
const BEST_SKILL = "Expert";
const HOW_TIERS_WORK = "/starsea#how-tiers-work";
const WHERE_ROW: Readonly<Record<WhereRole, string>> = {
  wood: "Dropped when chopping",
  tree: "Chopping drops",
  ore: "Dropped by",
};
const INFOBOX_COVERED_BY: Readonly<Record<string, readonly string[]>> = {
  "crop-grades": ["Grade", "Rank", OTHER_GRADES_ROW],
  "greenmarket-crops": ["Greenmarket price range"],
};

async function findByEnglishName(kinds: readonly Entity["kind"][], englishName: string): Promise<Entity | null> {
  const wanted = englishName.trim().toLowerCase();
  const lists = await Promise.all(kinds.map((kind) => listEntities(kind)));
  return lists.flat().find((other: Entity) => (other.name.eng ?? "").trim().toLowerCase() === wanted) ?? null;
}
const ISLETS_ROW = "Islets";
const ISLET_TABLE = "islets";
const INFOBOX_TWINS: Readonly<Record<string, readonly string[]>> = {
  "bond-levels/bff-gifts": ["BFF Outfit", "Secret Recipe"],
};

const ENTRY_TITLES = [
  "neighbor-routines",
  "neighbor-homes",
  "neighbor-stories",
  "neighbor-requests",
  "quests",
  "neighbor-services",
  "creature-sizes",
  "islets",
  "furniture-sets",
  "outfit-sets",
  "farming",
] as const;

function isEntryTitle(key: string): key is (typeof ENTRY_TITLES)[number] {
  return (ENTRY_TITLES as readonly string[]).includes(key);
}

const BOND_QUEST_TABLES = new Set(["bond-levels", "neighbor-requests"]);
const REQUESTED_KINDS = ["crop", "forage"] as const;

const CRITTER_GROUPS: CritterCategory[] = ["fish", "bug", "critter"];
const LIVING_PREVIEW = 12;
const TILE_CUTOFF = 8;
const FEWEST_FROM_SOURCE = 2;
const SET_SENTENCES = ["Full", "AllCrafted", "Mixed", "Sold", "Crafted", "From", "Elsewhere", "AllFrom"].map(
  (part) => `detail.set${part}`,
);
const ONE_SOURCE_SENTENCES = ["detail.setOneSource", "detail.setCardsFrom"];
const ROUTINE_TABLE = "neighbor-routines";
const GIFT_TASTES = "gift-tastes";
const BOX_SECTION = "box-contents";
const USED_IN_CUTOFF = 10;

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

const FAMILY_ANCHOR = "compare";
const FLOORING = "Flooring";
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
  const { say, owns } = await voices(locale as Locale);
  const name = localize(entity.name, locale);
  const dresser = entity.kind === "neighbor" ? dressCharacterByEntityId(entity.id) : null;
  const description = localize(entity.description, locale);
  const notes = localize(entity.notes, locale);
  const english = (text: Parameters<typeof inEnglish>[0]) => inEnglish(text, locale as Locale);
  const inEnglishNote = t("detail.shownInEnglish");
  const asWritten = (text: Parameters<typeof inEnglish>[0], body: ReactNode) => (
    <InEnglish shown={english(text)} note={inEnglishNote}>
      {body}
    </InEnglish>
  );

  const completedSets =
    entity.kind === "furniture"
      ? (await listEntities("furniture-set", { locale: locale as Locale })).filter((set) =>
          set.pieces.some((piece) => piece.id === entity.id),
        )
      : [];
  const linked = (relation: BacklinkRelation): Entity[] => {
    const found = backlinks.find((group) => group.relation === relation)?.entities ?? [];
    if (relation !== "partOf") return found;
    return [...found, ...completedSets.filter((set) => !found.some((other) => other.id === set.id))];
  };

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
  const hiddenRows = new Set<string>([DETAILS_ROW, WORKED_ROW, EXTRA_COPIES_ROW, MEETING_ROW]);
  const extraByLabel = new Map((entity.extra ?? []).map((row) => [row.label.eng ?? "", row]));
  const hasTagRows =
    (entity.kind === "clothing" || entity.kind === "furniture") &&
    tagsOf(entity.colors).length + tagsOf(entity.materials).length > 0;
  const structuredGifts = entity.kind === "neighbor" && entity.giftProfile?.value === "known";
  const added: InfoRow[] = [
    ...(entity.extra ?? [])
      .filter((row) => row !== starRow || starPrices.length <= 1)
      .filter((row) => !(structuredGifts && ALSO_TASTE_ROWS.has(row.label.eng ?? "")))
      .filter((row) => !(hasTagRows && TAG_ROWS.has(row.label.eng ?? "")))
      .map((row) => {
        const written = localize(row.label, locale);
        const relabel = extraLabel(row.label.eng);
        const label = relabel ? t(`detail.extraLabel.${relabel}`) : written;
        const shown = withoutOwnLabel(withoutOwnLabel(localize(row.value, locale), written), label);
        const listed = row.label.eng === EFFECTS_ROW ? distinctList(shown) : shown;
        const value = hasDyeCode(listed) ? <DyeColors parts={dyeParts(listed)} /> : listed;
        const ownPath = ownSitePath(row.href);
        return {
          label,
          eng: row.label.eng,
          value: ownPath ? (
            <Link href={ownPath} lang={english(row.value) ? "en" : undefined} className="link tap whitespace-pre-line">
              {value}
            </Link>
          ) : row.href?.startsWith("https://") ? (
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

  const wardrobePiece = isWardrobePiece(entity);
  const chips: ReactNode[] = [
    wardrobePiece ? <Tag key="type">{t("kinds.clothing")}</Tag> : <TypeChip key="type" entity={entity} />,
  ];
  if (entity.community) chips.push(<Tag key="community">{t("detail.community")}</Tag>);
  const lead: ReactNode[] = [];
  let leadBlock: ReactNode = null;
  let leadNote: ReactNode = null;
  let infoArt: ReactNode = null;
  let comesFrom: WhereRole | null = null;
  const dough = t("profit.dough");
  const sections: Section[] = [];
  let groups: InfoGroup[] = [];
  const inLead = new Set<string>();
  const compared = new Set<string>();
  const leadColumns: Record<string, ReadonlySet<string>> = {};
  const leadFacts = (facts: Fact[]): Fact[] => {
    for (const fact of facts) inLead.add(fact.label);
    return facts;
  };
  const strip = (facts: Fact[]): ReactNode =>
    facts.length < STRIP_MIN ? null : <FactStrip facts={leadFacts(facts)} />;
  const small = (value: ReactNode) => <span className="block text-lead leading-snug">{value}</span>;
  const firstNamed = (names: readonly ReactNode[], anchor: string): ReactNode => {
    const more = say("detail.moreNamed");
    const rest = names.length - STRIP_NAMED;
    return small(
      joinList(locale as Locale, [
        ...names.slice(0, rest > 0 ? STRIP_NAMED : undefined).map((name, at) => <Fragment key={at}>{name}</Fragment>),
        ...(rest > 0
          ? [
              <a key="more" href={`#${anchor}`} className="link tap">
                <Spoken locale={more.locale}>{more.t("detail.moreNamed", { count: rest })}</Spoken>
              </a>,
            ]
          : []),
      ]),
    );
  };
  const sourceName = (label: Localized): ReactNode => {
    const english = firstSource(label.eng ?? "");
    const short = shortSource(english);
    const giver = short && "neighbor" in short ? sourceNeighbors.find((each) => each.name.eng === short.neighbor) : undefined;
    const shop = allShops.find((each) => each.name.eng === english);
    const target = giver ?? shop;
    const href = target ? entityHref(target) : sourceHref(english);
    const words = localize(label, locale);
    return href ? (
      <Link href={href} className="link tap">
        {words}
      </Link>
    ) : (
      words
    );
  };
  const [allShops, ownMentions] = await Promise.all([listEntities("shop"), getEntityMentions(entity)]);
  const sourceNeighbors = entity.kind === "furniture-set" ? await listEntities("neighbor").catch(() => []) : [];
  const written = writtenDetails(entity);
  const exact = entity.kind === "furniture" || entity.kind === "clothing" ? await exactLead(entity, ownMentions) : null;
  const saying = (lines: readonly LeadLine[]): ReactNode[] =>
    lines.map((line, at) => <Fragment key={`said-${at}`}>{sayLine(line, say, locale as Locale)}</Fragment>);
  const earnedRack = (exact?.rackSales ?? 0) > 0;
  if (earnedRack) inLead.add(s.gameInfo.sources);
  const sourceList = entity.kind === "furniture" ? sourceLabels(entity) : [];
  const statedLines = written.length > 0 ? written : (exact?.lines ?? []);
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
  const isletZones = entity.kind === "critter" || entity.kind === "forage" || entity.kind === "crop" ? foundZones(ownMentions, linked("onIslets")) : [];
  let mergedIslets = false;
  let catchingShown = false;
  let shakenShown = false;
  let seasonShown = false;
  let dyeSection: Section | null = null;
  const isletsBlock = (places: readonly Planetoid[], itemSlug?: string): { fact: ReactNode; body: ReactNode } | null => {
    if (!places.some((place) => place.id === STARSEA_PLACE)) return null;
    const planets = places.filter((place) => place.id !== STARSEA_PLACE);
    if (isletZones.length === 0) {
      return planets.length === 0 && linked("onIslets").length === 0
        ? { fact: <span className="block text-lead leading-snug"><UnnamedIslets /></span>, body: <Para><UnnamedIslets /></Para> }
        : null;
    }
    return zonesBlock(planets, itemSlug);
  };
  const zonesBlock = (planets: readonly Planetoid[], itemSlug?: string): { fact: ReactNode; body: ReactNode } => {
    const onMap = isletZones.flatMap((zone) =>
      zone.islets.flatMap((islet) => (islet.page ? [isletMapHref(zone.id, islet.page.slug, itemSlug)] : [])),
    );
    return {
      fact: (
        <PlacesFact
          planets={planets}
          zones={isletZones}
          mapHref={onMap[0] ?? null}
          voice={say("where.isletCount", "where.moreIslets")}
        />
      ),
      body: (
        <>
          {planets.length > 0 && (
            <div className="mb-5">
              <WhereTable planetoids={[...planets]} head={whereHead} biomeLabel={biomeLabel} />
            </div>
          )}
          <FoundInZones zones={isletZones} />
        </>
      ),
    };
  };
  const harvestFacts = async (ownDays?: Field<number>): Promise<Fact[]> => {
    const crop = extraByLabel.get(CROP_NAME_ROW)?.value.eng;
    const { days, harvests } = cropHarvest(crop ? await getDataTable(CROP_GRADES_TABLE).catch(() => null) : null, crop);
    const grown = ownDays?.value ?? days;
    return [
      ...(grown === null
        ? []
        : [{ label: s.growthTime, icon: "hourglass" as const, value: `${format.number(grown)} ${grown === 1 ? s.day : s.days}` }]),
      ...(harvests === null ? [] : [{ label: s.harvests, icon: "sprout" as const, value: format.number(harvests) }]),
    ];
  };
  const dishesSection = async (dishes: readonly Recipe[]): Promise<Section[]> => {
    if (dishes.length === 0) return [];
    const index = dishIndex(await getDataTable(COOKING_TABLE).catch(() => null), locale as Locale);
    const known = dishesByType(index, dishes.map((dish) => dish.id));
    const rest = dishes.filter((dish) => !index.has(dish.id));
    return [
      {
        id: "cooks-into",
        title: t("relation.cooksInto"),
        tone: "recipes",
        body: (
          <>
            {known.length > 0 && <DishesByType groups={known} pages={new Map(dishes.map((dish) => [dish.id, dish]))} />}
            {rest.length > 0 && <DishLinks entities={rest} locale={locale as Locale} />}
          </>
        ),
      },
    ];
  };
  const sameEffectRows = async (table: DataTable | null): Promise<ReactNode> => {
    const dishes = sameEffect(dishIndex(table, locale as Locale), entity.id);
    const pages = await resolveRefs(dishes.map(({ id }) => ({ kind: "recipe" as const, id }))).catch(() => []);
    return pages.length > 0 ? <SameEffectRows dishes={dishes} pages={new Map(pages.map((page) => [page.id, page]))} /> : null;
  };
  const giftsSection = async (tags: readonly TagId[]): Promise<Section[]> => {
    const [neighbors, dictionary] = await Promise.all([
      listEntities("neighbor").catch(() => []),
      tagDictionary().catch(() => new Map()),
    ]);
    const matches = giftMatches(entity, tags, neighbors);
    if (matches.loves.length + matches.likes.length + matches.dislikes.length === 0) return [];
    return [
      {
        id: "gifts",
        title: t("giftRows.title"),
        jump: t("giftRows.jump"),
        tone: "neighbors",
        body: (
          <GiftRows
            matches={matches}
            dictionary={dictionary}
            reasons={say("giftRows.likesBecause", "giftRows.dislikesBecause")}
          />
        ),
      },
    ];
  };
  const sourceLine = async (material: Entity): Promise<ReactNode> => {
    const from = say("detail.materialFrom", "detail.materialFromPlaces", "where.moreIslets");
    const found = materialSource(material, await getWhere(refOf(material)).catch(() => null), from.locale);
    if (!found) return null;
    if (found.type === "text") return from.t("detail.materialFrom", { source: found.text });
    const refs: EntityRef[] =
      found.type === "refs" ? found.refs : found.named.flatMap(({ ref }) => (ref ? [{ kind: ref.kind, id: ref.id }] : []));
    const pages = new Map((await resolveRefs(refs).catch(() => [])).map((page) => [page.id, page]));
    const names: ReactNode[] =
      found.type === "refs"
        ? refs.flatMap((ref) => (pages.has(ref.id) ? [<EntityLink key={ref.id} entity={pages.get(ref.id)!} spoken={from.locale} />] : []))
        : found.named.map((named, at) => {
            const page = pages.get(named.ref?.id ?? "");
            return page ? <EntityLink key={at} entity={page} spoken={from.locale} /> : <Fragment key={at}>{localize(named.name, from.locale)}</Fragment>;
          });
    if (names.length === 0) return null;
    return (
      <>
        {from.t.rich("detail.materialFromPlaces", { places: () => joinList(from.locale, names) })}
        {found.more > 0 && (
          <>
            {", "}
            <Link href={`${entityHref(material)}#where`} className="link tap">
              {from.t("where.moreIslets", { count: found.more })}
            </Link>
          </>
        )}
      </>
    );
  };
  const listings = listingsFromMentions(entity.id, ownMentions, locale as Locale);
  const hyphenated = (text: string): string => (locale === "deu" ? hyphenateGerman(text) : text);
  const shopLink = (listing: ShopListing, spoken?: Locale): ReactNode => {
    const page = allShops.find((shop) => shop.stock && listing.sectionId.startsWith(shop.stock.prefix));
    return page ? <EntityLink entity={page} spoken={spoken} /> : listing.shop;
  };
  const listingLine = (listing: ShopListing): ReactNode => {
    return (
      <span key={`${listing.shop}-${listing.currencyKey}`} className="prose-links block">
        {t.rich("detail.shopListingLinked", {
          shop: () => shopLink(listing),
          price: format.number(listing.price),
          currency: hyphenated(listing.currency),
        })}
        {listing.temporary ? ` ${t("detail.shopListingLimited")}` : ""}
      </span>
    );
  };
  const listingValue = (): ReactNode => listings.map(listingLine);
  const listingRow = (): { label: string; value: ReactNode; icon: "tag" }[] =>
    listings.length > 0 ? [{ label: s.buyPrice, icon: "tag" as const, value: listingValue() }] : [];
  const sellRow = (field: Field<number>) => known(field, { label: s.sellPrice, icon: "coin" as const, value: <SellPrice field={field} /> });
  const neighborListings = listings.filter((listing) => sellsForNeighbors(listing.sectionId));
  const playerListings = listings.filter((listing) => !sellsForNeighbors(listing.sectionId));
  const soldLines = (offered: ShopListing[], line: "detail.soldAt" | "detail.soldForNeighbors"): ReactNode[] =>
    offered.map((listing) => {
      const { level, limit } = purchaseTerms(listing);
      const terms = [
        ...(level !== undefined ? [t("detail.shopLevelFrom", { level })] : []),
        ...(limit !== undefined ? [t("detail.purchaseLimit", { limit })] : []),
        ...(listing.temporary ? [t("detail.limitedTime")] : []),
      ];
      return (
        <Fragment key={`${listing.sectionId}-${listing.currencyKey}`}>
          {t.rich(line, {
            shop: () => shopLink(listing),
            price: format.number(listing.price),
            currency: listing.currency,
            terms: terms.length > 0 ? t("detail.soldAtTerms", { terms: terms.join(", ") }) : "",
          })}
        </Fragment>
      );
    });
  const sourceLead = (crafted: Recipe[] = []): ReactNode[] => {
    const obtained = extraByLabel.get(OBTAINED_ROW);
    const orCraft = say("detail.orCraft");
    const alsoSold = playerListings.length > 0 && crafted.every(isInspoCard);
    const craftLead =
      crafted.length === 0
        ? []
        : [
            alsoSold ? (
              <Spoken key="crafted" locale={orCraft.locale}>
                {orCraft.t("detail.orCraft")}
              </Spoken>
            ) : (
              <Fragment key="crafted">{t.rich("detail.craftedWith", { recipe: () => <EntityLinks entities={crafted} /> })}</Fragment>
            ),
          ];
    return [
      ...soldLines(playerListings, "detail.soldAt").slice(0, MAX_SOLD_LINES),
      ...craftLead,
      ...saying(statedLines),
      ...(playerListings.length === 0 && obtained && statedLines.length === 0
        ? [t("detail.sourceLine", { label: s.acquisition.furniture, source: sourceList.length > 1 ? allSources(sourceList, locale as Locale) : localize(obtained.value, locale) })]
        : []),
      ...soldLines(neighborListings, "detail.soldForNeighbors"),
    ];
  };
  const sellsLines = new Set<string>();
  const sells = (price: number): string => {
    const line = t("detail.lead.sells", { price: format.number(price), currency: dough });
    sellsLines.add(line);
    return line;
  };

  const seedLabel = (entity.extra ?? []).find((row) => row.label.eng === GROWN_FROM_ROW);
  const seedName = seedLabel?.value.eng;
  const sownFrom =
    seedLabel && seedName && (entity.kind === "forage" || entity.kind === "crop")
      ? await (async () => {
          const [seedPage, shops] = await Promise.all([
            findByEnglishName(["item", "crop", "forage"], seedName),
            getDataTable(SHOP_TABLE),
          ]);
          const listings = seedListings(shops, seedName, locale as Locale);
          return {
            hasOffer: listings.length > 0,
            node: (
              <span className="block">
                <span className="block">
                  {t.rich("detail.grownFrom", {
                    seed: () => (seedPage ? <EntityLink entity={seedPage} icon /> : localize(seedLabel.value, locale)),
                  })}
                </span>
                {listings.map(({ offer, rotating }) => {
                  const shopPage =
                    allShops.find((shop) => shop.stock && offer.sectionId.startsWith(shop.stock.prefix)) ?? null;
                  const terms = [
                    ...(offer.level !== undefined ? [t("detail.seedShopLevel", { level: offer.level })] : []),
                    ...(offer.limit !== undefined ? [t("detail.seedLimit", { limit: offer.limit })] : []),
                    ...(rotating ? [t("detail.seedRotating")] : []),
                  ];
                  return (
                    <span key={offer.sectionId} className="mt-0.5 block text-small font-normal text-muted">
                      {t.rich("detail.seedSource", {
                        shop: () => (shopPage ? <EntityLink entity={shopPage} /> : offer.shop),
                        price: format.number(offer.price),
                        currency: offer.currency,
                      })}
                      {terms.map((term) => `, ${term}`).join("")}
                    </span>
                  );
                })}
              </span>
            ),
          };
        })()
      : null;
  const hideSownRows = () => {
    if (!sownFrom) return;
    hiddenRows.add(GROWN_FROM_ROW);
    if (sownFrom.hasOffer) hiddenRows.add(SEED_PRICE_ROW);
  };
  const writtenGrowRows = (): InfoRow[] =>
    added
      .filter((row) => row.eng && GROW_ROWS.includes(row.eng))
      .filter((row) => !(sownFrom && row.eng === GROWN_FROM_ROW))
      .filter((row) => !(sownFrom?.hasOffer && row.eng === SEED_PRICE_ROW))
      .sort((a, b) => GROW_ROWS.indexOf(a.eng!) - GROW_ROWS.indexOf(b.eng!));
  const growSection = (rows: InfoRow[]): Section[] => {
    for (const row of [...GROW_ROWS, CROP_NAME_ROW]) hiddenRows.add(row);
    return rows.length > 0
      ? [{ id: "grow", title: s.acquisition.crop, tone: "gallery", body: <FactTable rows={rows} /> }]
      : [];
  };

  const setVoice = say(...SET_SENTENCES);
  const costWords = (cost: SetCost, { t, format, list }: Voice): string => {
    const total = list(cost.prices.map((price) => `${format.number(price.amount)} ${price.currency}`));
    if (cost.sold === cost.count) return t("detail.setFull", { total });
    if (cost.crafted === cost.count) return t("detail.setAllCrafted", { count: cost.count });
    const source = cost.sources.length === 1 ? cost.sources[0] : "";
    if (cost.other === cost.count) return source ? t("detail.setAllFrom", { count: cost.count, source }) : "";
    const parts = [
      ...(cost.sold > 0 ? [t("detail.setSold", { total, count: cost.sold })] : []),
      ...(cost.crafted > 0 ? [t("detail.setCrafted", { count: cost.crafted })] : []),
      ...(cost.other > 0
        ? [source ? t("detail.setFrom", { count: cost.other, source }) : t("detail.setElsewhere", { count: cost.other })]
        : []),
    ];
    return t("detail.setMixed", { count: cost.count, parts: parts.join(", ") });
  };
  const familyVoice = say("detail.family.title", "detail.family.differs", "detail.family.shared", "detail.family.thisOne");
  const craft = t("detail.craft");
  const familySection = async (lead: Furniture): Promise<Section[]> => {
    const family = familyOf(await furnitureGroups(), lead.id);
    if (family?.lead !== lead.id) return [];
    const members = await resolveRefs(family.members.map((id) => ({ kind: "furniture" as const, id }))).catch(() => []);
    if (members.length < 2) return [];
    const terms = await pieceTerms(members, await tagDictionary(), say, locale as Locale, s.tiles);
    const traits = familyTraits(terms, family.differs);
    const { t: words } = familyVoice;
    const named = (trait: FamilyTrait) => words(`detail.family.traits.${trait}`);
    const compares = { count: members.length, complete: family.complete && members.length === family.members.length ? "yes" : "no" };
    for (const { id } of members) compared.add(id);
    return [
      {
        id: FAMILY_ANCHOR,
        title: words("detail.family.title", { stem: family.stem, ...compares }),
        jump: words("detail.family.jump", compares),
        tone: "furniture",
        body: (
          <>
            <Para>
              <Spoken locale={familyVoice.locale}>
                {traits.length === 0
                  ? words("detail.family.onlyLook")
                  : words("detail.family.differs", { traits: familyVoice.list(traits.map(named)) })}
              </Spoken>
            </Para>
            <FamilyRows
              terms={terms}
              current={lead.id}
              voice={familyVoice}
              craft={craft}
              locale={locale as Locale}
              format={format}
              colors={traits.includes("color")}
            />
          </>
        ),
      },
    ];
  };
  const setTable = async (all: readonly Entity[]): Promise<ReactNode> => {
    const pieces = all.filter((piece) => piece.kind === "furniture");
    const terms = await pieceTerms(pieces, await tagDictionary(), say, locale as Locale, s.tiles);
    const total = setCost(
      terms.map(({ way, source }) => {
        if (way?.type === "source") return { ...way, label: source };
        return way?.type === "price" && setVoice.locale !== locale ? { ...way, currency: counted(way.currencyKey) } : way;
      }),
    );
    const cost = costWords(total, setVoice);
    const materials = allMaterials(terms);
    const groups = await furnitureGroups();
    const wall = pieces.find((piece) => {
      const other = pairOf(groups, piece.id);
      return piece.subCategory !== FLOORING && pieces.some((each) => each.id === other);
    });
    const floor = wall && pieces.find((piece) => piece.id === pairOf(groups, wall.id));
    const words = say("detail.setTable.room", "detail.setTable.materials");
    return (
      <>
        {cost && (
          <Para>
            <Spoken locale={setVoice.locale}>{cost}</Spoken>
          </Para>
        )}
        <PieceRows terms={terms} craft={craft} locale={locale as Locale} format={format} />
        {materials.length > 0 && (
          <p className="mt-4 max-w-measure text-small">
            <Spoken locale={words.locale}>
              {words.t("detail.setTable.materials", {
                count: terms.filter((each) => each.materials.length > 0).length,
                materials: materialText(materials, words.locale, words.format),
              })}
            </Spoken>
          </p>
        )}
        {wall && floor && (
          <p className="prose-links mt-3 max-w-measure text-small">
            <Spoken locale={words.locale}>
              {words.t.rich("detail.setTable.room", {
                wall: () => <EntityLink entity={wall} spoken={words.locale} />,
                floor: () => <EntityLink entity={floor} spoken={words.locale} />,
              })}
            </Spoken>
          </p>
        )}
      </>
    );
  };
  const familyLink = async (piece: Furniture): Promise<ReactNode> => {
    const family = familyOf(await furnitureGroups(), piece.id);
    if (!family || family.lead === piece.id) return null;
    const lead = await resolveRef({ kind: "furniture", id: family.lead });
    if (!lead) return null;
    return (
      <p className="prose-links mb-3 max-w-measure text-small">
        <Spoken locale={familyVoice.locale}>
          {familyVoice.t.rich("detail.family.oneOf", {
            stem: family.stem,
            count: family.members.length,
            complete: family.complete ? "yes" : "no",
            link: (chunks) => (
              <Link href={`${entityHref(lead)}#${FAMILY_ANCHOR}`} className="link tap font-extrabold">
                {chunks}
              </Link>
            ),
          })}
        </Spoken>
      </p>
    );
  };
  const roomLine = async (id: string): Promise<ReactNode> => {
    const other = pairOf(await furnitureGroups(), id);
    const page = other ? await resolveRef({ kind: "furniture", id: other }) : null;
    if (!page) return null;
    const key = page.subCategory === FLOORING ? "detail.pair.floor" : "detail.pair.wall";
    const voice = say(key);
    return (
      <Spoken locale={voice.locale}>
        {voice.t.rich(key, { pair: () => <EntityLink entity={page} spoken={voice.locale} /> })}
      </Spoken>
    );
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
      const likedTags = tagsOf(entity.likedTags);
      const dislikedTags = tagsOf(entity.dislikedTags);
      const gifts = await tagDictionary();
      const pool = [...likedTags, ...dislikedTags].some(hasItemList) ? await tagPool() : null;
      const tags = (ids: readonly string[]) => ids.map((id) => tasteTag(tagThing(id, gifts, locale as Locale, pool)));
      const tiles = (items: readonly Entity[]) =>
        items.map((entity) => ({
          key: entity.id,
          name: localize(entity.name, locale),
          href: entityHref(entity),
          art: artSource(entity),
        }));
      const hasTastes = loved.length + liked.length + disliked.length + likedTags.length + dislikedTags.length > 0;
      if (!npc && hasTastes) {
        const lovedNotes = await giftNotes(loved, allShops, say);
        sections.push({
          id: GIFT_TASTES,
          title: t("detail.giftTastes"),
          jump: t("giftRows.jump"),
          tone: "neighbors",
          body: (
            <>
              <GiftTastesBox
                wide
                labels={{
                  loves: s.gameInfo.loves,
                  likes: s.gameInfo.likes,
                  dislikes: s.gameInfo.dislikes,
                  furniture: t("kinds.furniture"),
                  clothing: t("kinds.clothing"),
                }}
                loves={tiles(loved).map((item, at) => ({
                  ...item,
                  note: lovedNotes.get(item.key),
                  preview: <PreviewBody entity={loved[at]} />,
                }))}
                likes={{ items: tiles(liked), tags: tags(likedTags) }}
                dislikes={{ items: tiles(disliked), tags: tags(dislikedTags) }}
              />
              <Link href={giftPlanHref(entity.slug)} className="link mt-3 inline-flex min-h-11 items-center font-bold">
                {t("giftPlan.planLink")}
              </Link>
            </>
          ),
        });
      }
      lead.push(
        t.rich(
          !npc
            ? "detail.lead.neighborPlain"
            : meetsOnYourPlanet(entity)
              ? "detail.lead.npcPlain"
              : "detail.lead.npcAnywhere",
          { ...rich, name },
        ),
      );
      groups = [
        {
          title: s.details,
          rows: [...(birthday ? [{ label: s.birthday, value: birthday, translated: true }] : []), ...added],
        },
      ];
      const house = entity.houseRequest?.value;
      if (house && !npc) {
        const [buyPiece, craftPiece] = await Promise.all([resolveRefs([house.buy.entity]), resolveRefs([house.craft.entity])]);
        const total = house.category.qualifying.length;
        const categoryHref = `/furniture?request=${house.category.kind}`;
        sections.push({
          id: "house-setup",
          title: localize(house.questName, locale),
          tone: "neighbors",
          body: (
            <>
              <QuestTileRow>
                {[
                  buyPiece[0] && (
                    <RelTile
                      key="buy"
                      entity={buyPiece[0]}
                      note={s.gameInfo.houseBuy.replace("{price}", format.number(house.buy.price))}
                    />
                  ),
                  craftPiece[0] && <RelTile key="craft" entity={craftPiece[0]} note={s.gameInfo.houseCraft} />,
                  <QuestChoiceTile
                    key="choice"
                    href={categoryHref}
                    title={localize(house.category.prepare, locale)}
                    note={s.gameInfo.houseSeeAll.replace("{count}", String(total))}
                    kind={house.category.kind}
                  />,
                ].filter(Boolean)}
              </QuestTileRow>
              <p className="mt-3 text-small text-muted">{s.gameInfo.houseHandedOver}</p>
              {house.confidence === "conflict" && <p className="text-small text-muted">{s.gameInfo.houseConflict}</p>}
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
      const meetings = meetingsOf(entity, rowOf(entity, MEETING_ROW) ? await listEntities("neighbor").catch(() => []) : []);
      if (meetings.length > 0) {
        const voice = say("detail.meeting.story", "detail.meeting.title");
        sections.push({
          id: "stories",
          title: voice.t("detail.meeting.title"),
          tone: "neighbors",
          body: (
            <ul className="prose-links flex max-w-measure flex-col gap-3">
              {meetings.map(({ neighbor, anchor, text }) => (
                <li key={neighbor.id}>
                  <Spoken locale={voice.locale}>
                    {voice.t.rich("detail.meeting.story", {
                      name: localize(neighbor.name, voice.locale),
                      link: (chunks) => (
                        <Link href={`${entityHref(neighbor)}${anchor}`} className="link tap font-extrabold">
                          {chunks}
                        </Link>
                      ),
                    })}
                  </Spoken>{" "}
                  <span lang={english(text) ? "en" : undefined}>{localize(text, locale)}</span>
                </li>
              ))}
            </ul>
          ),
        });
      }
      for (const run of allShops.filter((shop) => shop.keeper?.id === entity.id)) {
        sections.push({
          id: `shop-${run.slug}`,
          title: localize(run.name, locale),
          tone: "shops",
          body: <ShopGlance shop={run} keeperName={name} />,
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
      const onIsletsToo = isletsBlock(places);
      mergedIslets = onIsletsToo !== null;
      const whereFact = onIsletsToo?.fact ?? <EntityLinks entities={places} />;
      const sketches = await creatureSketches();
      const shadow = entity.category === "fish" ? shadowGroup(ownMentions) : null;
      const alikeIds = shadow
        ? sameShadow(sketches, entity.id, rowRefs([shadow]))
        : entity.category === "fish"
          ? []
          : whileThere(sketches, entity.id);
      const alike = (await resolveRefs(alikeIds.map((id) => ({ kind: "critter" as const, id }))).catch(() => [])).map(creatureRow);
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
      const className = creatureClassName(entity, locale);
      const galaxyHits = ownMentions
        .filter((mention) => mention.key === GALAXY_TABLE)
        .flatMap((mention) => mention.rows.map((row) => ({ galaxy: row.galaxy, title: mention.section.title })))
        .filter((hit): hit is { galaxy: Localized; title: Localized } => isLocalizedCell(hit.galaxy));
      const planets = galaxyHits.length > 0 ? await listEntities("planetoid") : [];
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
                      <Link href={classHref(entity.classKey)} className="link tap">
                        {className}
                      </Link>
                    ),
                  },
                ]
              : []),
            ...galaxyHits.map((hit) => {
              const planet = planets.find((each) => each.name.eng === hit.galaxy.eng);
              return {
                label: s.galaxy,
                value: (
                  <>
                    {planet ? (
                      <Link href={entityHref(planet)} className="link tap">
                        {localize(hit.galaxy, locale)}
                      </Link>
                    ) : (
                      localize(hit.galaxy, locale)
                    )}
                    {`: ${localize(hit.title, locale)}`}
                  </>
                ),
              };
            }),
            ...(starPrices.length > 1
              ? [
                  {
                    label: s.sellPrice,
                    value: (
                      <StarPriceList
                        prices={starPrices.map((price, at) => ({
                          stars: at + 1,
                          label: t("profit.stars", { count: at + 1 }),
                          amount: format.number(price),
                        }))}
                      />
                    ),
                  },
                ]
              : sellRow(entity.sellPrice)),
          ],
        },
        {
          title: s.availability,
          rows: [
            ...(places.length > 0 ? [{ label: s.where, value: whereFact }] : []),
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
            ...(places.length > 0 ? [{ label: s.where, icon: "pin" as const, value: whereFact }] : []),
            ...(rules.length > 0
              ? [
                  { label: s.season, icon: "leaf" as const, value: single ? <SeasonWords seasons={single.seasons} /> : varies },
                  { label: s.time, icon: "clock" as const, value: single ? <TimeWords hours={single.hours} /> : varies },
                  { label: s.weather, icon: "cloud" as const, value: single ? <WeatherWords weather={single.weather} /> : varies },
                ]
              : []),
            ...(sizeText ? [{ label: s.size, icon: "ruler" as const, value: <span className="tabular-nums">{sizeText}</span> }] : []),
          ])}
        />
      );
      if (rules.length > 0) {
        sections.push({
          id: "when",
          title: s.whenTitle,
          tone: "gallery",
          body: rules.map((rule, index) => (
            <div key={index} className={index > 0 ? "mt-5 border-t border-line-strong pt-4" : undefined}>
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
              {rule.seasons && rule.seasons.length > 0 && rule.seasons.length < SEASONS.length && (
                <YearStrip
                  seasons={rule.seasons}
                  said={seasonSentence(rule.seasons, say)}
                  turnIn={say("detail.yearStrip.inSeason", "detail.yearStrip.outOfSeason").locale}
                />
              )}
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
      if (onIsletsToo || places.length > 1 || places.some(saysMore)) {
        sections.push({
          id: "where",
          title: s.whereTitle,
          tone: "gallery",
          body: onIsletsToo?.body ?? <WhereTable planetoids={places} head={whereHead} biomeLabel={biomeLabel} />,
        });
      }
      if (alike.length > 0) {
        catchingShown = shadow !== null;
        const shadowVoice = say("detail.sameShadowIntro");
        const cell = (key: string) => {
          const value = shadow?.[key];
          return isLocalizedCell(value) ? localize(value, shadowVoice.locale) : "";
        };
        sections.push({
          id: shadow ? "same-shadow" : "while-there",
          title: t(shadow ? "detail.sameShadow" : "detail.whileThere"),
          ...(shadow ? { jump: t("detail.sameShadowJump") } : {}),
          tone: "gallery",
          body: (
            <>
              {shadow && (
                <Para>
                  {shadowVoice.t("detail.sameShadowIntro", {
                    shadow: cell("shadow"),
                    difficulty: cell("difficulty"),
                    water: cell("water"),
                  })}
                </Para>
              )}
              <CreatureRows
                rows={alike}
                habitat={
                  shadow
                    ? (creature) => localize(creature.extra?.find((row) => row.label.eng === HABITAT_ROW)?.value, locale)
                    : undefined
                }
              />
            </>
          ),
        });
      }
      sections.push(...(await dishesSection(dishes)));
      break;
    }

    case "crop": {
      const graded = await gradeLines(entity);
      if (graded.length > 0) {
        lead.push(...saying(graded));
        hiddenRows.add(HOW_TO_GROW_ROW);
      } else lead.push(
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
      const onIsletsToo = isletZones.length > 0 ? zonesBlock([], entity.slug) : null;
      mergedIslets = onIsletsToo !== null;
      const harvest = await harvestFacts(entity.growthDays);
      leadBlock = (
        <FactStrip
          facts={leadFacts([
            ...(sownFrom ? [{ label: s.where, icon: "pin" as const, value: sownFrom.node }] : []),
            ...(onIsletsToo ? [{ label: t("where.foundOn"), icon: "pin" as const, value: onIsletsToo.fact }] : []),
            { label: s.growIn, icon: "sprout" as const, value: <SeasonWords seasons={entity.seasons} /> },
            ...harvest,
            ...sellRow(entity.sellPrice),
          ])}
        />
      );
      groups = [
        {
          title: s.details,
          rows: [
            { label: s.type, value: <TypeWord entity={entity} /> },
            ...sellRow(entity.sellPrice),
            ...(sownFrom?.hasOffer ? [] : known(entity.seedPrice, { label: s.seedPrice, value: <Price field={entity.seedPrice} /> })),
          ],
        },
        {
          title: s.growing,
          rows: [
            { label: s.growIn, value: <SeasonWords seasons={entity.seasons} /> },
            ...harvest,
            ...known(entity.regrows, { label: s.regrows, value: <Value field={entity.regrows} /> }),
            ...added,
          ],
        },
      ];
      const grow = growSection([
        ...writtenGrowRows(),
        ...(sownFrom?.hasOffer ? [] : known(entity.seedPrice, { label: s.seedPrice, value: <Price field={entity.seedPrice} /> })),
        ...harvest,
        ...known(entity.regrows, { label: s.regrows, value: <Value field={entity.regrows} /> }),
      ]);
      if (onIsletsToo) {
        sections.push({ id: "where", title: s.whereTitle, tone: "gallery", body: onIsletsToo.body });
      }
      sections.push(...grow);
      break;
    }

    case "forage": {
      const where = await getWhere(refOf(entity));
      comesFrom = whereRole(where);
      const sourced =
        where && comesFrom
          ? {
              role: comesFrom,
              where,
              entities: new Map((await resolveRefs(whereRefs(where))).map((other) => [other.id, other])),
            }
          : null;
      const showsPlace = sourced !== null && !(sourced.role === "ore" && sourced.where.status === "unknown");
      const planetoids = await resolveRefs(entity.locations);
      const onIsletsToo = sourced
        ? null
        : planetoids.length === 0 && isletZones.length > 0
          ? zonesBlock([], entity.slug)
          : isletsBlock(planetoids, entity.slug);
      mergedIslets = onIsletsToo !== null;
      const family = inheritsFrom(entity) ? await getEntity("forage", inheritsFrom(entity)!) : null;
      const inherited = (family?.extra ?? [])
        .filter((row) => INHERITED_ROWS.has(row.label.eng ?? ""))
        .map((row) => ({ label: localize(row.label, locale), value: localize(row.value, locale) }));
      const treeRow = (entity.extra ?? []).find((row) => SOURCE_TREE_ROWS.includes(row.label.eng ?? ""));
      const tree = treeRow?.value.eng ? await findByEnglishName(["forage", "crop"], treeRow.value.eng) : null;
      const bearer = tree ?? (treeRow ? null : await treeOf(entity));
      const whereValue: ReactNode =
        planetoids.length > 0 ? (
          (onIsletsToo?.fact ?? <EntityLinks entities={planetoids} />)
        ) : bearer ? (
          <EntityLink entity={bearer} />
        ) : treeRow ? (
          localize(treeRow.value, locale)
        ) : (
          (sownFrom?.node ?? null)
        );
      if (!sourced && whereValue === sownFrom?.node) hideSownRows();
      const placeless = !sourced && !whereValue && !onIsletsToo;
      const originLines = written.length > 0 ? [] : placedLines(entity);
      const originInCallout = placeless && listings.length === 0 && originLines.length > 0;
      const obtainedRow = extraByLabel.get(OBTAINED_ROW) ?? extraByLabel.get(HOW_TO_GET_ROW);
      const onlyTree =
        sourced?.role === "wood" && sourced.where.droppedBy.length === 1 ? sourced.where.droppedBy[0] : null;
      const placed = sourced && sourced.role !== "wood" && sourced.where.places.length > 0 ? sourced : null;
      const ore = sourced?.role === "ore" ? oreLead(sourced.where) : null;
      if (ore && sourced) {
        const voice = say(...ORE_SENTENCES);
        const { places } = sourced.where;
        const islets: ReactNode[] = places.slice(0, NAMED_ISLETS).map((place, at) => {
          const page = sourced.entities.get(place.ref?.id ?? "");
          return page ? <EntityLink key={at} entity={page} spoken={voice.locale} /> : <Fragment key={at}>{localize(place.name, voice.locale)}</Fragment>;
        });
        if (places.length > NAMED_ISLETS) {
          islets.push(
            <a key="more" href="#where" className="link tap">
              {voice.t("where.moreIslets", { count: places.length - NAMED_ISLETS })}
            </a>,
          );
        }
        lead.push(
          ...oreSentences(ore, entity.name, voice).map(({ key, values }) => (
            <Spoken key={key} locale={voice.locale}>
              {voice.t.rich(key, { ...rich, ...values })}
            </Spoken>
          )),
        );
        if (islets.length > 0) {
          lead.push(
            <Spoken locale={voice.locale}>
              {voice.t.rich("where.lookOn", { islets: () => joinList(voice.locale, islets) })}
            </Spoken>,
          );
        }
      } else if (onlyTree || placed || planetoids.length > 0 || sourced || (tree && treeRow?.label.eng !== GROWS_ON_ROW)) lead.push(
        onlyTree && sourced
          ? t.rich("where.chop", {
              ...rich,
              name,
              article: articleFor(localize(onlyTree.name, locale)),
              tree: () => <Names list={[onlyTree]} entities={sourced.entities} />,
            })
          : placed
          ? t.rich(placed.role === "tree" ? "where.itemGrows" : "where.itemFound", {
              ...rich,
              name,
              islets: () => <Names list={placed.where.places} entities={placed.entities} />,
            })
          : sourced?.role === "wood"
          ? await woodSentence(sourced.where, name, locale as Locale)
          : planetoids.length > 0
          ? t.rich("detail.lead.forage", { ...rich, name, places: () => <EntityLinks entities={planetoids} /> })
          : tree
            ? t.rich("detail.lead.forageTree", { ...rich, name, tree: () => <EntityLink entity={tree} /> })
            : t.rich("detail.lead.foragePlain", { ...rich, name }),
      );
      else {
        const graded = await gradeLines(entity);
        const crop = extraByLabel.get(CROP_NAME_ROW);
        const fruit = crop ? [] : await fruitLines(entity);
        if (graded.length > 0) hiddenRows.add(HOW_TO_GROW_ROW);
        lead.push(
          ...(crop && seedLabel && graded.length === 0
            ? [t("detail.lead.forageCrop", { name, seeds: localize(seedLabel.value, locale) })]
            : saying(graded.length > 0 ? graded : fruit.length > 0 ? fruit : await plainForageLines(entity))),
        );
      }
      lead.push(
        ...saying(written),
        ...saying(originInCallout ? [] : originLines),
        ...soldLines(playerListings, "detail.soldAt"),
        ...soldLines(neighborListings, "detail.soldForNeighbors"),
        ...saying(await composterLines(entity)),
      );
      if (playerListings.length > 0) hiddenRows.add(HOW_TO_GET_ROW);
      if (entity.sellPrice.value !== null) {
        lead.push(sells(entity.sellPrice.value));
      }
      const howToGet: ReactNode =
        playerListings.length > 0 && !sourced && !whereValue
          ? listingValue()
          : !placeless
            ? null
            : listings.length > 0
              ? listingValue()
              : originInCallout
                ? small(saying(originLines))
                : obtainedRow
                  ? small(
                      <span lang={english(obtainedRow.value) ? "en" : undefined}>
                        {firstSource(localize(obtainedRow.value, locale))}
                      </span>,
                    )
                  : null;
      const harvest = await harvestFacts();
      const seasonFact: Fact[] = wardrobePiece
        ? []
        : [{ label: s.season, icon: "leaf", value: <SeasonWords seasons={entity.seasons} /> }];
      if (howToGet && obtainedRow) hiddenRows.add(obtainedRow.label.eng ?? "");
      leadBlock = (
        <FactStrip
          facts={leadFacts([
            ...(howToGet ? [{ label: s.acquisition.furniture, icon: "bag" as const, value: howToGet }] : []),
            ...(sourced && showsPlace
              ? [
                  {
                    label: t(
                      sourced.role === "wood" ? "where.comesFrom" : sourced.role === "tree" ? "where.grows" : "where.foundOn",
                    ),
                    icon: "pin" as const,
                    value: <WhereCard {...sourced} />,
                  },
                ]
              : whereValue && !sourced
                ? [{ label: s.where, icon: "pin" as const, value: whereValue }]
                : []),
            ...(onIsletsToo && planetoids.length === 0
              ? [{ label: t("where.foundOn"), icon: "pin" as const, value: onIsletsToo.fact }]
              : []),
            ...(placeless && !howToGet && (entity.seasons?.length ?? 0) % SEASONS.length === 0
              ? [...sellRow(entity.sellPrice), ...seasonFact]
              : [...seasonFact, ...sellRow(entity.sellPrice)]),
            ...harvest,
          ])}
        />
      );
      groups = [
        {
          title: s.details,
          rows: [
            { label: s.type, value: wardrobePiece ? t("kinds.clothing") : <TypeWord entity={entity} /> },
            ...sellRow(entity.sellPrice),
            ...listingRow(),
            ...inherited,
          ],
        },
        {
          title: s.availability,
          rows: [
            ...(planetoids.length > 0 && !sourced
              ? [{ label: s.where, value: <EntityLinks entities={planetoids} /> }]
              : []),
            ...(wardrobePiece ? [] : [{ label: s.season, value: <SeasonWords seasons={entity.seasons} /> }]),
            ...harvest,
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
      if (sourced) {
        hiddenRows.add(WHERE_ROW[sourced.role]);
        const deposits = ownMentions.find((mention) => mention.section.id === DEPOSITS_SECTION)?.section.columns ?? [];
        sections.push({
          id: "where",
          title: sourced.role === "ore" ? s.whereTitle : t("where.grows"),
          tone: "gallery",
          body:
            sourced.role === "wood" ? (
              <TreeRows {...sourced} />
            ) : sourced.role === "tree" ? (
              <GrowsHere {...sourced} />
            ) : (
              <MinedHere
                {...sourced}
                labels={{
                  deposit: columnLabel(deposits, "deposit", locale as Locale),
                  chance: columnLabel(deposits, "chance", locale as Locale),
                  times: columnLabel(deposits, "times", locale as Locale),
                }}
              />
            ),
        });
        if (sourced.role === "tree") {
          const shaking = ownMentions.find((mention) => `${mention.key}/${mention.section.id}` === SHAKING_SECTION);
          sections.push({
            id: "drops",
            title: t("where.whenChopped"),
            tone: "gallery",
            body: <DropRows {...sourced} />,
            ...(shaking ? { beside: "tree" } : {}),
          });
          if (shaking) {
            shakenShown = true;
            hiddenRows.add(SHAKING_ROW);
            const pages = (await Promise.all(FRUIT_KINDS.map((kind) => listEntities(kind)))).flat();
            const byId = new Map<string, Entity>(pages.map((page) => [page.id, page]));
            const shaken = linkFruit(shaking, pages);
            const fruitPages = rowRefs(shaken.rows).flatMap((id) => byId.get(id) ?? []);
            const whole = await Promise.all(
              fruitPages.map(async (page) => (await getEntity(page.kind, page.slug).catch(() => null)) ?? page),
            );
            const dishCount = new Map(whole.map((page) => [page.id, "cooksInto" in page ? (page.cooksInto?.length ?? 0) : 0]));
            sections.push({
              id: "data-drops",
              title: t("where.whenShaken"),
              tone: "gallery",
              beside: "tree",
              body: (
                <ShakenRows
                  rows={shaken.rows.flatMap((row) =>
                    rowItems(row, "item").map((item, at) => {
                      const page = byId.get(item.ref ?? "");
                      return {
                        key: `${item.name.eng}-${at}`,
                        name: page ? <EntityLink entity={page} icon /> : localize(item.name, locale),
                        chance: isLocalizedCell(row.chance) ? localize(row.chance, locale) : String(row.chance ?? ""),
                        dishes: dishCount.get(page?.id ?? "") ?? 0,
                      };
                    }),
                  )}
                />
              ),
            });
          }
          const growth = ownMentions.find(
            (mention) => mention.key === GROWTH_TABLE && mention.section.id === "trees",
          );
          const seeds = await resolveRefs(
            rowRefs(growth?.rows ?? []).map((id) => ({ kind: id.split(".")[0] as Entity["kind"], id })),
          );
          const cells: ItemsContext = {
            lookup: (id) => seeds.find((other) => other.id === id),
            locale: locale as Locale,
            number: new Intl.NumberFormat(HTML_LANG[locale as Locale]),
          };
          const stageRows = ["seed", "stages"].flatMap((key) => {
            const list = (growth?.rows ?? []).flatMap((row) => rowItems(row, key));
            return growth && list.length > 0
              ? [
                  {
                    label: columnLabel(growth.section.columns, key, locale as Locale),
                    value: <Items list={list} ctx={cells} />,
                  },
                ]
              : [];
          });
          if (growth && stageRows.length > 0) {
            sections.push({
              id: `data-${GROWTH_TABLE}`,
              title: localize(growth.title, locale),
              tone: "gallery",
              body: <FactTable rows={stageRows} />,
            });
          }
        }
      } else if (planetoids.length > 0 || onIsletsToo) {
        sections.push({
          id: "where",
          title: s.whereTitle,
          tone: "gallery",
          body: onIsletsToo?.body ?? <WhereTable planetoids={planetoids} head={whereHead} biomeLabel={biomeLabel} />,
        });
      }
      if (isCrop(entity)) {
        hiddenRows.add(REGROWS_ROW);
        sections.push(...growSection([...writtenGrowRows(), ...harvest, ...added.filter((row) => row.eng === REGROWS_ROW)]));
      }
      break;
    }

    case "clothing": {
      const startUnlocked = (entity.extra ?? []).some((row) => row.label.eng === DEFAULT_UNLOCKED_ROW);
      const category = s.clothingCategory[entity.category];
      chips.push(<Tag key="category">{category}</Tag>);
      const offer = offerOf(ownMentions);
      if ((offer && offer.price !== null) || neighborListings.length > 0) {
        leadColumns[SHOP_TABLE] = new Set(["price", "currency"]);
      }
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
      lead.push(...sourceLead());
      groups = [
        {
          title: s.details,
          rows: [
            { label: s.category, value: category },
            ...(startUnlocked ? [] : sellRow(entity.sellPrice)),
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
      const category = s.itemCategory[entity.category];
      chips.push(<Tag key="category">{category}</Tag>);
      const [allItems, skinRewards] = await Promise.all([listEntities("item"), loadSkinRewards()]);
      const skinGroups = await loadToolSkinGroups(allItems);
      const itemById = new Map(allItems.map((each) => [each.id, each]));
      const skinOf = itemById.get(skinGroups.baseOf.get(entity.id) ?? "");
      const skinList = (skinGroups.skinsOf.get(entity.id) ?? []).flatMap((id) => itemById.get(id) ?? []);
      const family = new Set([...(skinOf ? [skinOf.id] : []), ...(skinGroups.skinsOf.get(skinOf?.id ?? entity.id) ?? [])]);
      const banners = family.size > 0 ? await listEntities("banner").catch(() => []) : [];
      const callName = t("nav.starsea-call");
      const skinSource = (skin: Entity, linked: boolean): ReactNode => {
        const reward = skinRewards.get((skin.name.eng ?? "").trim().toLowerCase());
        if (reward) return t("detail.skinReward", { count: reward.count, category: localize(reward.category, locale) });
        const source = skin.extra?.find((row) => row.label.eng === OBTAINED_ROW)?.value;
        const banner = skinBanner(source, banners);
        if (banner) return <>{callName}: {linked ? <EntityLink entity={banner} /> : localize(banner.name, locale)}</>;
        const short = shortSkinSource(source);
        return localize(short, locale) ? <Spoken locale={english(short) ? "eng" : (locale as Locale)}>{localize(short, locale)}</Spoken> : null;
      };
      const skinNotes = (list: readonly Entity[]) => Object.fromEntries(list.map((skin) => [skin.id, skinSource(skin, false)]));
      if (skinList.length > 0) hiddenRows.add(SKINS_ROW);
      if (skinOf) {
        hiddenRows.add(SKIN_OF_ROW);
        lead.push(t.rich("detail.lead.skin", { name, tool: () => <EntityLink entity={skinOf} /> }));
      } else if (!description) {
        lead.push(t.rich(`detail.lead.item.${entity.category}`, { ...rich, name }));
      }
      if (entity.sellPrice.value !== null) {
        lead.push(sells(entity.sellPrice.value));
      }
      const offer = offerOf(ownMentions);
      if (offer && offer.price !== null) leadColumns[SHOP_TABLE] = new Set(["price", "currency"]);
      const plants = (await Promise.all([listEntities("crop"), listEntities("forage")])).flat();
      const grows = grownFrom(entity, plants);
      const seedOffer = seedListings(await getDataTable(SHOP_TABLE).catch(() => null), entity.name.eng ?? "", locale as Locale)[0]?.offer;
      if (grows.length > 0 && seedOffer && seedOffer.price > 0) {
        const shop = allShops.find((each) => each.stock && seedOffer.sectionId.startsWith(each.stock.prefix));
        const line = seedOffer.limit !== undefined && seedOffer.limit > 1 ? "detail.seedBuyLimit" : "detail.seedBuy";
        const buying = say(line);
        lead.push(
          buying.t.rich(line, {
            shop: () => (shop ? <EntityLink entity={shop} spoken={buying.locale} /> : seedOffer.shop),
            price: buying.format.number(seedOffer.price),
            currency: buying.locale === locale ? seedOffer.currency : seedOffer.currencyKey,
            limit: buying.format.number(seedOffer.limit ?? 0),
          }),
        );
        const level = seedUnlockLevel(entity);
        if (level !== null) lead.push(t("detail.seedUnlock", { level }));
      }
      lead.push(...saying(written));
      if (grows.length > 0 && !seedOffer && playerListings.length === 0) {
        lead.push(...saying(await seedOriginLines(entity, regularPlant(grows))));
      }
      groups = [
        {
          title: s.details,
          rows: [
            { label: s.category, value: category },
            ...(skinOf
              ? [{ label: t("detail.skinOf"), value: <EntityLink entity={skinOf} />, translated: true }]
              : []),
            ...listingRow(),
            ...sellRow(entity.sellPrice),
            ...added,
          ],
        },
      ];
      const sold =
        playerListings.length > 0
          ? playerListings
          : (listingsFromTable(withItemRefs(await getDataTable(SHOP_TABLE).catch(() => null), allItems), locale as Locale).get(entity.id) ?? []);
      const regular = sold.filter((listing) => !listing.temporary && !sellsForNeighbors(listing.sectionId));
      const obtainedRow = extraByLabel.get(OBTAINED_ROW) ?? extraByLabel.get(HOW_TO_GET_ROW);
      const howRow = extraByLabel.get(HOW_TO_GET_ROW)?.value.eng ?? "";
      const seller = regular.length === 0 ? allShops.find((shop) => shop.name.eng && howRow.startsWith(`${shop.name.eng}:`)) : undefined;
      const shopPrice = extraByLabel.get(SHOP_PRICE_ROW);
      const ownSource = skinOf ? skinSource(entity, true) : null;
      const how: ReactNode[] = ownSource
        ? [ownSource]
        : regular.length > 0
          ? regular.map((listing) => <Fragment key={listing.sectionId}>{shopLink(listing)}</Fragment>)
          : seller
            ? [<EntityLink key={seller.id} entity={seller} />]
            : obtainedRow
              ? [sourceName(obtainedRow.value)]
              : [];
      const prices: Fact[] =
        regular.length > 0
          ? [
              {
                label: s.buyPrice,
                icon: "tag",
                value: (
                  <>
                    {joinList(
                      locale as Locale,
                      regular.map((listing) => (
                        <Fragment key={listing.sectionId}>
                          {t("profit.amount", { amount: format.number(listing.price), currency: listing.currency })}
                          {listing.free && ` (${lowerFirst(listing.free, locale as Locale)})`}
                        </Fragment>
                      )),
                    )}
                    {regular.map(
                      (listing) =>
                        listing.free &&
                        listing.restocks && (
                          <span key={listing.sectionId} className="mt-1 block text-small font-normal text-muted">
                            {listing.restocks}
                          </span>
                        ),
                    )}
                  </>
                ),
              },
            ]
          : shopPrice
            ? [{ label: s.buyPrice, icon: "tag", value: localize(shopPrice.value, locale) }]
            : sellRow(entity.sellPrice);
      if (how.length > 0) {
        const obtainedFrom = extraByLabel.get(OBTAINED_ROW)?.value.eng ?? "";
        const sellers = [...regular.flatMap((listing) => allShops.find((shop) => shop.stock && listing.sectionId.startsWith(shop.stock.prefix)) ?? []), ...(seller ? [seller] : [])];
        leadBlock = (
          <FactStrip
            facts={leadFacts([{ label: s.acquisition.furniture, icon: "bag", value: small(joinList(locale as Locale, how)) }, ...prices])}
            className="lg:items-stretch! lg:[&>div:not(:first-child)]:pt-4"
          />
        );
        hiddenRows.add(HOW_TO_GET_ROW);
        const saysMore = ownSource && skinBanner(extraByLabel.get(OBTAINED_ROW)?.value, banners);
        const sellerNamed = sellers.some((shop) => shop.name.eng && obtainedFrom.includes(shop.name.eng));
        if (!saysMore && (sellers.length === 0 || sellerNamed)) {
          hiddenRows.add(OBTAINED_ROW);
        }
      }
      if (skinList.length > 0) {
        sections.push({
          id: "skins",
          title: t("detail.skins"),
          tone: "items",
          body: <RelRow entities={skinList} notes={skinNotes(skinList)} />,
        });
      }
      if (skinOf) {
        const others = (skinGroups.skinsOf.get(skinOf.id) ?? []).flatMap((id) =>
          id === entity.id ? [] : (itemById.get(id) ?? []),
        );
        if (others.length > 0) {
          sections.push({
            id: "other-skins",
            title: t("detail.otherSkins", { tool: localize(skinOf.name, locale) }),
            tone: "items",
            body: <RelRow entities={others} notes={skinNotes(others)} />,
          });
        }
      }
      if (grows.length > 0) {
        const growth = seedGrowth(entity, plants);
        sections.push({
          id: "grows-into",
          title: t("detail.growsInto"),
          tone: "gallery",
          body: (
            <>
              <RelRow
                entities={grows}
                facts={Object.fromEntries(
                  grows.map((plant) => {
                    const grade = plant.extra?.find((row) => row.label.eng === GRADE_ROW)?.value;
                    const price = "sellPrice" in plant ? plant.sellPrice.value : null;
                    return [
                      plant.id,
                      [localize(grade, locale), price === null ? null : <DoughAmount key="price" amount={price} />].filter(Boolean),
                    ];
                  }),
                )}
              />
              {growth && (
                <p className="mt-3 max-w-measure text-small">
                  <span className="font-extrabold">{localize(growth.label, locale)}:</span> {localize(growth.value, locale)}
                </p>
              )}
            </>
          ),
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
      const alsoRelated = related.filter((each) => !family.has(each.id));
      if (alsoRelated.length > 0) {
        sections.push({
          id: "related",
          title: s.related,
          tone: "items",
          body: <RelRow entities={alsoRelated} />,
        });
      }
      break;
    }

    case "currency": {
      if (!description) lead.push(t.rich("detail.lead.currency", { ...rich, name }));
      const facts = currencyFacts(entity, locale as Locale);
      if (facts.inGame.length > 0 || facts.help.length > 0) {
        sections.push({
          id: "in-game",
          title: s.gameInfo.inGame,
          tone: "currencies",
          body: (
            <>
              {facts.inGame.map((line, at) => (
                <p key={`d${at}`} className="max-w-measure">
                  {line}
                </p>
              ))}
              {facts.help.map((line, at) => (
                <p key={`h${at}`} className="max-w-measure text-small text-muted">
                  {line}
                </p>
              ))}
            </>
          ),
        });
      }
      const [pools, poolTable, usedEntities] = await Promise.all([
        listEntities("banner"),
        getDataTable(POOL_TABLE),
        resolveRefs(facts.uses.flatMap((use) => (use.entity ? [use.entity] : []))),
      ]);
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
        ...usedEntities,
      ].filter((other, at, list) => list.findIndex((each) => each.id === other.id) === at);
      const shelved = (
        await Promise.all(
          spend.flatMap((other) =>
            other.kind === "shop" && other.stock
              ? [
                  getDataTable(other.stock.table)
                    .catch(() => null)
                    .then((table) => ({ shop: other, shelves: shelvesFor(shopShelves(table, other.stock), entity.name.eng) })),
                ]
              : [],
          ),
        )
      ).filter(({ shelves }) => shelves.length > 0);
      const otherSpend = spend.filter((other) => !shelved.some(({ shop }) => shop.id === other.id));
      shown = shown.filter((relation) => relation !== "acceptedAt" && relation !== "spentOn");
      const rows = added.map((row) =>
        row.eng === SPENT_ROW && spend.length > 0 ? { ...row, value: <EntityLinks entities={spend} />, translated: true } : row,
      );
      groups = rows.length > 0 ? [{ title: s.details, rows }] : [];
      const spendNames = new Set(spend.map((other) => localize(other.name, locale as Locale)));
      const usedText = facts.uses.filter((use) => !use.entity && !spendNames.has(use.label));
      const earned = await earning(entity, say);
      const earnedRow = extraByLabel.get(EARNED_ROW);
      if (earned) hiddenRows.add(EARNED_ROW);
      const obtainedFrom = entity.sources?.value ?? [];
      const earnFacts: ReactNode[] = earned
        ? earned.rows.map((row) =>
            row.href ? (
              <Link key={row.key} href={row.href} className="link tap">
                {row.name}
              </Link>
            ) : (
              row.name
            ),
          )
        : obtainedFrom.length > 0
          ? obtainedFrom.map((line) => sourceName(line.label))
          : earnedRow
            ? [localize(earnedRow.value, locale)]
            : [];
      const spendFacts: ReactNode[] = [
        ...spend.map((other) => <EntityLink key={other.id} entity={other} />),
        ...usedText.map((use) => use.label),
      ];
      if (earnFacts.length > 0 && spendFacts.length > 0) {
        leadBlock = strip([
          { label: t("detail.whereToEarn"), icon: "coin", value: firstNamed(earnFacts, "earn") },
          { label: t("detail.whereToSpend"), icon: "bag", wide: true, value: firstNamed(spendFacts, "spend") },
        ]);
        hiddenRows.add(EARNED_ROW);
        hiddenRows.add(SPENT_ROW);
      }
      const terms = await loadCurrencyTerms(entity);
      const copies = rowOf(entity, EXTRA_COPIES_ROW);
      const spendTerms: LeadLine[] = [...terms.spend, ...(copies ? [{ text: copies.value }] : [])];
      if (earned || facts.obtain.length > 0 || terms.earn.length > 0) {
        const limit = say("earn.bazaarLimit");
        sections.push({
          id: "earn",
          title: t("detail.whereToEarn"),
          tone: "currencies",
          body: (
            <>
              <TermLines lines={terms.earn} say={say} locale={locale as Locale} />
              {terms.qualities.length > 0 && <QualityRows qualities={terms.qualities} say={say} locale={locale as Locale} />}
              {terms.earn.length === 0 && facts.obtain.length > 0 && (
                <ul className="mb-3 flex flex-col gap-1 last:mb-0">
                  {facts.obtain.map((line, at) => (
                    <li key={at}>{line}</li>
                  ))}
                </ul>
              )}
              {earned?.limited && (
                <Para>
                  <Spoken locale={limit.locale}>{limit.t("earn.bazaarLimit")}</Spoken>
                </Para>
              )}
              {earned && <EarnRows rows={earned.rows} />}
            </>
          ),
        });
      }
      const hasMoreToSpend = spend.length > 0 || spendTerms.length > 0;
      if (hasMoreToSpend || usedText.length > 0) {
        sections.push({
          id: "spend",
          title: t("detail.whereToSpend"),
          tone: "shops",
          body: (
            <>
              <TermLines lines={spendTerms} say={say} locale={locale as Locale} />
              {shelved.map(({ shop, shelves }) => (
                <Fragment key={shop.id}>
                  <SubHeading>
                    <EntityLink entity={shop} />
                  </SubHeading>
                  <ShelfRows shop={shop} shelves={shelves} />
                </Fragment>
              ))}
              {otherSpend.length > 0 && (
                <div className={shelved.length > 0 ? "mt-5" : undefined}>
                  <RelRow entities={otherSpend} />
                </div>
              )}
              {usedText.length > 0 && hasMoreToSpend && (
                <>
                  <SubHeading>{s.gameInfo.inGame}</SubHeading>
                  {usedText.map((use, at) => (
                    <Para key={at}>{use.label}</Para>
                  ))}
                </>
              )}
              {usedText.length > 0 && !hasMoreToSpend && (
                <ul className="flex flex-col gap-1">
                  {usedText.map((use, at) => (
                    <li key={at}>{use.label}</li>
                  ))}
                </ul>
              )}
            </>
          ),
        });
      }
      if (entity.slug === DOUGH_SLUG) {
        const [sketches, grades, season, seasonOn] = await Promise.all([
          creatureSketches(),
          getDataTable(CROP_GRADES_TABLE).catch(() => null),
          getDataTable(SEASON_TABLE).catch(() => null),
          seasonRunsNow(SEASON_TABLE),
        ]);
        const best = topSellers(sketches);
        const cropVoice = say("detail.cropRanges", "detail.cropRange");
        const trackVoice = say("detail.doughTracks");
        const pages = await resolveRefs(
          best.flatMap((group) => group.ids.map((id) => ({ kind: "critter" as const, id }))),
        ).catch(() => []);
        const groups = best
          .map(({ category, ids }) => ({
            category,
            rows: ids.flatMap((id) => pages.find((page) => page.id === id) ?? []).map(creatureRow),
          }))
          .filter((group) => group.rows.length > 0);
        if (groups.length > 0) {
          sections.push({
            id: "best-sellers",
            title: t("detail.bestSellers"),
            tone: "gallery",
            body: (
              <DoughEarners
                groups={groups}
                crops={gradeRanges(grades, cropVoice.locale)}
                cropVoice={cropVoice}
                tracks={seasonOn ? doughTracks(season, trackVoice.locale) : []}
                trackVoice={trackVoice}
              />
            ),
          });
          seasonShown = true;
        }
      }
      const converts = facts.seasonEnd ? await resolveRef(facts.seasonEnd.to) : null;
      const ending = entity.seasonEnd?.value ? await seasonEndingNow(entity.seasonEnd.value) : null;
      if (ending || converts) {
        const endVoice = say(ending?.over ? "detail.gameInfo.seasonEnded" : "detail.gameInfo.seasonEnds");
        const [before, after = ""] = s.gameInfo.seasonEndConverts.split("{currency}");
        sections.push({
          id: "season-end",
          title: s.gameInfo.seasonEndTitle,
          tone: "currencies",
          body: (
            <>
              {ending && (
                <p className="max-w-measure">
                  <Spoken locale={endVoice.locale}>{seasonEndSentence(ending, endVoice)}</Spoken>
                </p>
              )}
              {converts && (
                <p className="max-w-measure">
                  {before}
                  <EntityLink entity={converts} />
                  {after}
                </p>
              )}
            </>
          ),
        });
      }
      for (const money of await currencySections(entity, locale as Locale, { get: t("detail.exchangeGet"), pay: t("detail.exchangePay") })) {
        sections.push({
          id: `currency-${money.id}`,
          title: money.title,
          tone: "currencies",
          body: <CurrencyTable section={money} locale={locale as Locale} />,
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
      leadBlock = strip([
        ...(accepted.length > 0
          ? [{ label: t("detail.strip.paysWith"), icon: "coin" as const, value: <EntityLinks entities={accepted} /> }]
          : []),
        ...(keeper ? [{ label: t("detail.strip.keptBy"), icon: "star" as const, value: <EntityLink entity={keeper} /> }] : []),
        ...(shelves.length > 0
          ? [
              {
                label: t("detail.strip.inStock"),
                icon: "bag" as const,
                value: (
                  <a href="#stock" className="link tap tap-flat tabular-nums">
                    {format.number(stockSummary(shelves, locale as Locale).count)}
                  </a>
                ),
              },
            ]
          : []),
      ]);
      if (leadBlock) for (const label of [s.keeper, s.currency]) inLead.add(label);
      const rows = [
        ...(keeper ? [{ label: s.keeper, value: <EntityLink entity={keeper} /> }] : []),
        ...(accepted.length > 0
          ? [{ label: s.currency, value: <EntityLinks entities={accepted} /> }]
          : []),
        ...added,
      ];
      groups = rows.length > 0 ? [{ title: s.details, rows }] : [];
      if (entity.stock && shelves.length > 0) {
        sections.push({
          id: "stock",
          title: s.stock,
          tone: "shops",
          body: <ShopShelves shelves={shelves} />,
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
      const pulls = parts.find(
        ({ section }) => section.id.startsWith("pool-") && section.columns.some((column) => column.key === DIRECT_COLUMN),
      )?.section;
      const pulled = pulls ? new Set(rowRefs(pulls.rows)).size : 0;
      leadBlock = strip([
        ...(endText
          ? [
              {
                label: entity.status === "past" ? t("detail.strip.ended") : t("bannerSchedule.ends"),
                icon: "clock" as const,
                value: small(endText),
              },
            ]
          : []),
        ...(costs.length > 0 ? [{ label: s.costs, icon: "tag" as const, value: <EntityLinks entities={costs} /> }] : []),
        ...(pulls && pulled > 0
          ? [
              {
                label: s.pieceCount,
                icon: "bag" as const,
                value: (
                  <a href={`#${pulls.id}`} className="link tap tap-flat tabular-nums">
                    {format.number(pulled)}
                  </a>
                ),
              },
            ]
          : []),
      ]);
      if (leadBlock) inLead.add(t("bannerSchedule.ends"));
      lead.push(
        t.rich("detail.lead.banner", { ...rich, name }),
        t.rich("detail.lead.bannerTracker", {
          tracker: t("starseaCall.title"),
          link: (chunks: ReactNode) => (
            <Link href={`/starsea-call?pool=${entity.slug}#tracker`} className="link">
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
        const [lists, named] = await Promise.all([
          Promise.all(ENTITY_KINDS.map((kind) => listEntities(kind))),
          namedEntities(["item", "currency"]),
        ]);
        const byId = new Map<string, Entity>(lists.flat().map((other) => [other.id, other]));
        const fullTables = [...new Set(parts.map((part) => part.table))];
        const paying = costs[0] ? await loadPoolTerms(parts.map(({ section }) => section), costs[0]) : null;
        const listed = paying ? parts.filter(({ section }) => !section.id.startsWith("pool-")) : parts;
        const allPools = fullTables.map((table) => (
          <p key={table} className="mt-3 text-small">
            <Link href={tableHref(table)} className="link inline-flex min-h-11 items-center font-extrabold">
              {t("detail.everyPool")}
            </Link>
          </p>
        ));
        if (paying) {
          sections.push({
            id: "what-it-takes",
            title: t("poolTerms.title"),
            tone: "starsea-call",
            body: (
              <>
                <PoolTermsBody loaded={paying} cost={costs[0]} say={say} />
                {listed.length === 0 && allPools}
              </>
            ),
          });
        }
        listed.forEach(({ section }, at) => {
          const shown = linkNamed(
            { source: section, ...shownTable(section.columns, section.rows, locale as Locale, (id) => byId.get(id)) },
            named,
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
                {at === listed.length - 1 && allPools}
              </>
            ),
          });
        });
      }
      break;
    }

    case "islet": {
      const [neighbor, table] = await Promise.all([
        entity.neighbor ? resolveRef(entity.neighbor) : null,
        entity.zone ? getDataTable(entity.zone.table) : null,
      ]);
      const zone = zoneSection(table, entity.zone);
      const appearsIn = zoneCell(zone, entity.name.eng);
      const zoneEntry = zoneRow(zone, entity.name.eng);
      const home = homeZone(table, entity);
      const galaxy = isletGalaxy(table, entity);
      const inZone = say(`detail.islet.in.${entity.type}`);
      const [creatures, specialties] = await Promise.all([
        resolveRefs(withRowRefs(entity.creatures, zoneEntry?.creatures)),
        resolveRefs(withRowRefs(entity.specialties, zoneEntry?.specialties)),
      ]);
      const isletCreatures = creatures.filter((creature): creature is Critter => creature.kind === "critter");
      const type = t(`isletType.${entity.type}`);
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
      if (entity.type !== "other") chips.push(<Tag key="isletType" wrap>{type}</Tag>);
      if (galaxy) chips.push(<Tag key="galaxy">{t(`galaxy.${galaxy}`)}</Tag>);
      lead.push(
        entity.type === "encounter" && neighbor
          ? home && appearsIn && (owns("detail.islet.encounterIn") || !owns("detail.lead.isletEncounter"))
            ? say("detail.islet.encounterIn").t.rich("detail.islet.encounterIn", {
                ...rich,
                name: localize(entity.name, say("detail.islet.encounterIn").locale),
                neighbor: () => <EntityLink entity={neighbor} spoken={say("detail.islet.encounterIn").locale} />,
                zone: () => (
                  <Link href={`/starsea#${home.id}`} className="link tap">
                    {localize(appearsIn, say("detail.islet.encounterIn").locale)}
                  </Link>
                ),
              })
            : t.rich("detail.lead.isletEncounter", {
              ...rich,
              name,
              neighbor: () => <EntityLink entity={neighbor} />,
            })
          : zone && entity.zone && (owns(`detail.islet.in.${entity.type}`) || !owns(`detail.lead.islet.${entity.type}`))
            ? inZone.t.rich(`detail.islet.in.${entity.type}`, {
                ...rich,
                name: localize(entity.name, inZone.locale),
                zone: () => (
                  <Link href={`/starsea#${home?.id ?? entity.zone!.section}`} className="link tap">
                    {localize(appearsIn ?? zone.title, inZone.locale)}
                  </Link>
                ),
              })
            : t.rich(`detail.lead.islet.${entity.type}`, { ...rich, name }),
      );
      if (entity.type !== "encounter") {
        const opening = isletOpening(entity.unlock.value);
        if (opening?.type === "start") lead.push(t("detail.islet.openStart"));
        if (opening?.type === "landings") lead.push(t("detail.islet.openLandings", { count: opening.count }));
        const lookFor = namedSpecialties(specialties);
        if (lookFor.length > 0) {
          const look = say("detail.islet.lookFor");
          lead.push(look.t.rich("detail.islet.lookFor", { items: () => <EntityLinks entities={lookFor} spoken={look.locale} /> }));
        } else if (isletCreatures.length > 0) {
          lead.push(t("detail.islet.features", { count: isletCreatures.length }));
        }
      }
      const tierVoice = say("detail.islet.tiers");
      const chances = tierChances(localize(entity.tiers, tierVoice.locale));
      if (chances.length > 0) {
        leadNote = (
          <p className="prose-links mb-3 max-w-measure text-small">
            {tierVoice.t("detail.islet.tiers", { chances: chances.join(", ") })}{" "}
            <Link href={HOW_TIERS_WORK} className="link tap font-extrabold">
              {t("voyage.tierGuide.summary")}
            </Link>
          </p>
        );
      }
      if (entity.zone && zoneEntry && entity.type !== "encounter") {
        leadBlock = (
          <ShowOnMap
            href={isletMapHref(entity.zone.section, entity.slug)}
            label={say("isletMap.onStarsea").t("isletMap.onStarsea")}
          />
        );
      }
      groups = [
        {
          title: s.details,
          rows: [
            { label: s.type, value: type },
            ...(galaxy ? [{ label: s.galaxy, value: t(`galaxy.${galaxy}`) }] : []),
            ...(zone && entity.zone
              ? [
                  {
                    label: s.zone,
                    value: (
                      <Link href={`/starsea#${home?.id ?? entity.zone.section}`} className="link">
                        {localize(appearsIn ?? zone.title, locale)}
                      </Link>
                    ),
                  },
                ]
              : []),
            ...(entity.zone?.section === SEASON_ZONE
              ? [
                  {
                    label: t("detail.season"),
                    value: (
                      <Link href={SEASON_GUIDE_HOME} className="link">
                        {t("detail.seasonOfSnowfall")}
                      </Link>
                    ),
                  },
                ]
              : []),
            ...(entity.unlock.value === null
              ? []
              : [{ label: t("browse.labels.unlock"), value: <LocalizedField field={entity.unlock} /> }]),
            ...added,
          ],
        },
      ];
      if (neighbor) {
        const [loves, skillTable] = await Promise.all([
          resolveRefs(neighbor.lovedGifts),
          getDataTable(SKILLS_TABLE).catch(() => null),
        ]);
        const skillSection = skillTable?.sections[0];
        const skillRow = skillSection?.rows.find((row) => rowRefs([row]).includes(neighbor.id));
        const skills = (skillSection?.columns ?? []).flatMap((column) => {
          const level = skillRow?.[column.key];
          return isLocalizedCell(level) && level.eng === BEST_SKILL ? [localize(column.label, locale)] : [];
        });
        sections.push({
          id: "neighbor",
          title: say("detail.islet.meet").t("detail.islet.meet", { name: localize(neighbor.name, say("detail.islet.meet").locale) }),
          tone: "neighbors",
          body: (
            <NeighborCard
              neighbor={neighbor}
              skills={skills.sort((a, b) => a.localeCompare(b, HTML_LANG[locale]))}
              loves={loves}
              say={say}
            />
          ),
        });
      }
      const featured = creatureGroups(isletCreatures);
      if (featured.length > 0) {
        sections.push({
          id: "creatures",
          title: t("voyage.creatures"),
          tone: "gallery",
          body: featured.map((group) => (
            <Fragment key={group.category}>
              <SubHeading count={group.rows.length}>{t(`detail.featuredGroup.${group.category}`)}</SubHeading>
              <CreatureRows rows={group.rows} />
            </Fragment>
          )),
        });
      }
      if (specialties.length > 0) {
        sections.push({
          id: "specialties",
          title: t("voyage.specialties"),
          tone: "gallery",
          body: <RelRow entities={specialties} />,
        });
        const makes = await whatToMake(specialties).catch(() => []);
        if (makes.length > 0) {
          sections.push({
            id: "what-to-make",
            title: t("detail.islet.make"),
            jump: t("detail.islet.makeJump"),
            tone: "recipes",
            body: <WhatToMake rows={makes} voice={say("detail.makeGives")} />,
          });
        }
      }
      if (entity.type !== "encounter" && entity.zone) {
        const listed = await Promise.all(CHEST_REWARD_KINDS.map((kind) => listEntities(kind).catch(() => [])));
        const rewards = chestRewards(listed.flat(), entity.zone.section);
        if (rewards.length > 0) {
          const chest = say("detail.islet.chests", "detail.islet.chestsChance");
          sections.push({
            id: "chests",
            title: chest.t("detail.islet.chests"),
            tone: "gallery",
            body: (
              <>
                <Para>
                  <Spoken locale={chest.locale}>{chest.t("detail.islet.chestsChance")}</Spoken>
                </Para>
                <RelRow entities={rewards} />
              </>
            ),
          });
        }
      }
      const written = puzzleSteps(entity.notes ?? {}, locale as Locale)?.body;
      const help = written ? entity.notes : entity.map?.puzzleHelp;
      const steps = written || localize(help, locale).trim();
      const map = isletMapSection({
        entity,
        name: (spoken) => localize(entity.name, spoken),
        neighbor,
        crops: await resolveRefs(uniqueRefs(entity.map?.landmarks ?? [])),
        steps: steps ? asWritten(help, <Markdown>{steps}</Markdown>) : null,
        say,
        locale: locale as Locale,
      });
      if (map) {
        const { hasAnswers, title, jump, body } = map;
        const place = hasAnswers ? 0 : neighbor ? 1 : sections.length;
        sections.splice(place, 0, { id: ISLET_MAP, title, jump, tone: "gallery", body });
      }
      break;
    }

    case "furniture-set":
    case "outfit-set": {
      const pieces = await resolveRefs(entity.pieces);
      const pieceMentions = await Promise.all(pieces.map((piece) => getEntityMentions(piece)));
      const offers = pieceMentions.map((mentions) => offerOf(mentions));
      const first = offers[0];
      const oneShop =
        first?.page && first.price !== null && offers.every(
          (offer) => offer?.page?.id === first.page?.id && offer?.price !== null && offer?.currency === first.currency,
        )
          ? first
          : null;
      const offered = pieces.map((piece, index) => listingsFromMentions(piece.id, pieceMentions[index], locale as Locale));
      const forPlayer = offered.map((list) => list.filter((listing) => !sellsForNeighbors(listing.sectionId)));
      const forNeighbors = offered.map((list) => list.filter((listing) => sellsForNeighbors(listing.sectionId)));
      const { totals, unsold } = setTotals(forPlayer);
      const neighborShop = forNeighbors.flat()[0];
      const neighborRows = setTotals(forNeighbors).totals.map((entry) => ({
        label: t("detail.neighborSetPrice"),
        value: t.rich(entry.covered < pieces.length ? "detail.neighborSetPartial" : "detail.neighborSetTotal", {
          count: pieces.length,
          price: format.number(entry.total),
          currency: entry.currency,
          covered: entry.covered,
          shop: () => shopLink(neighborShop),
        }),
      }));
      const elsewhere = piecesBySource(
        pieces.filter((_, index) => forPlayer[index].length === 0),
        new Map(pieces.map((piece, index) => [piece.id, pieceMentions[index]])),
      );
      const boxes = await resolveRefs(
        elsewhere.flatMap((source) => (source.box ? [{ kind: "item" as const, id: source.box }] : [])),
      );
      const sourceRow =
        elsewhere.length > 0
          ? [
              {
                label: s.acquisition.clothing,
                value: (
                  <ul className="grid gap-0.5">
                    {elsewhere.map((source) => {
                      const box = boxes.find((each) => each.id === source.box);
                      return (
                        <li key={source.key}>
                          {t.rich(source.box ? "detail.setFromBox" : "detail.setFromSource", {
                            count: source.count,
                            source: () => (box ? <EntityLink entity={box} /> : localize(source.label, locale)),
                          })}
                        </li>
                      );
                    })}
                  </ul>
                ),
              },
            ]
          : [];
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
      if (entity.kind === "outfit-set") {
        const facts = [
          ...sourceRow.map((row) => ({ ...row, icon: "bag" as const })),
          ...totalRows.map((row) => ({ ...row, icon: "tag" as const })),
          ...neighborRows.map((row) => ({ ...row, icon: "gift" as const })),
        ].map((fact) => ({ ...fact, wide: true, value: <span className="tap-links block text-lead leading-snug">{fact.value}</span> }));
        if (facts.length > 0) leadBlock = <FactStrip facts={leadFacts(facts)} />;
      }
      if (entity.kind === "furniture-set") {
        const sources = entity.sources?.value ?? [];
        const crafted = pieces.length > 0 && pieces.every((piece, index) => piece.kind === "furniture" && piece.recipe && forPlayer[index].length === 0);
        const regular = setTotals(forPlayer.map((list) => list.filter((listing) => !listing.temporary))).totals;
        const full = regular.find((entry) => entry.covered === pieces.length);
        const several = elsewhere.length > 1;
        leadBlock = strip([
          ...(sources.length > 0
            ? [
                {
                  label: s.acquisition.furniture,
                  icon: "bag" as const,
                  value: small(sources.map((line, at) => <span key={at} className="block">{sourceName(line.label)}</span>)),
                },
              ]
            : []),
          ...(full
            ? [
                {
                  label: t("detail.strip.fullPrice"),
                  icon: "tag" as const,
                  value: t("profit.amount", { amount: format.number(full.total), currency: full.currency }),
                },
              ]
            : crafted
              ? [{ label: t("detail.strip.fullPrice"), icon: "tag" as const, value: t("detail.strip.allCrafted") }]
              : []),
          ...(pieces.length > 0
            ? [
                {
                  label: s.pieceCount,
                  icon: "star" as const,
                  value: (
                    <a href="#pieces" className="link tap tap-flat tabular-nums">
                      {format.number(pieces.length)}
                    </a>
                  ),
                },
              ]
            : []),
        ]);
        if (leadBlock) {
          if (sources.length > 0) for (const label of [t("itemFinder.types.shop"), s.gameInfo.sources]) inLead.add(label);
          if (full) inLead.add(s.totalPrice);
          if (several) inLead.delete(s.acquisition.furniture);
        }
      }
      groups = [
        {
          title: s.details,
          rows: [
            ...(oneShop?.page ? [{ label: t("itemFinder.types.shop"), value: <EntityLink entity={oneShop.page} /> }] : []),
            ...totalRows,
            ...sourceRow,
            ...neighborRows,
            ...(pieces.length > 0
              ? [
                  {
                    label: t("plate.found"),
                    signedIn: true,
                    value: (
                      <span className="inline-flex items-center gap-x-2">
                        <span className="tabular-nums">
                          <FoundCount ids={pieces.map((piece) => piece.id)} /> / {format.number(pieces.length)}
                        </span>
                        {entity.kind === "furniture-set" && (
                          <SetComplete ids={pieces.map((piece) => piece.id)} size="sm" />
                        )}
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
          body: entity.kind === "furniture-set" ? await setTable(pieces) : <RelRow entities={pieces} />,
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
      const category = s.furnitureCategory[entity.category];
      const ownSet = setPage(
        linked("partOf"),
        "furniture-set",
        entity.setTheme.value ?? undefined,
        true,
      );
      chips.push(<Tag key="category">{category}</Tag>);
      const sizeRow = known(entity.size, {
        label: s.size,
        icon: "ruler" as const,
        value: <Value field={entity.size}>{(value) => sizeText(value, s.tiles)}</Value>,
      });
      const offer = shopOffer(ownMentions, locale as Locale);
      const furnitureOffer = offerOf(ownMentions);
      const obtained = (entity.extra ?? []).find((row) => SOURCE_ROWS.has(row.label.eng ?? ""));
      const noun = locale === DEFAULT_LOCALE ? pieceNoun(entity) : null;
      lead.push(
        noun
          ? t.rich(noun.key, { ...rich, name, noun: noun.noun })
          : t.rich(locale === DEFAULT_LOCALE ? "detail.lead.furnitureKind" : "detail.lead.furniture", {
              ...rich,
              name,
              category: category.toLowerCase(),
              kind: entity.category,
            }),
      );
      if (offer && offer.price !== null) leadColumns[SHOP_TABLE] = new Set(["price", "currency"]);
      if (recipes.length === 0 && obtained && (!offer || localize(obtained.value, locale).includes(offer.shop))) {
        inLead.add(localize(obtained.label, locale));
      }
      if (entity.setTheme.value) lead.push(t("detail.lead.set", { set: entity.setTheme.value }));
      const regularShop = playerListings.find((listing) => !listing.temporary && listing.price > 0);
      const shopOrCraft = say("detail.shopOrCraft");
      leadBlock = (
        <FactStrip
          facts={leadFacts([
            ...(recipes.length > 0 || offer || obtained || exact
              ? [
                  {
                    label: s.acquisition.furniture,
                    icon: "bag" as const,
                    value:
                      recipes.length > 0 && regularShop ? (
                        <Spoken locale={shopOrCraft.locale}>
                          {shopOrCraft.t.rich("detail.shopOrCraft", {
                            shop: () => shopLink(regularShop, shopOrCraft.locale),
                            craft: (chunks) => (
                              <a href={`#${recipes.some(isInspoCard) ? CRAFT_SECTION_ID : "get"}`} className="link tap">
                                {chunks}
                              </a>
                            ),
                          })}
                        </Spoken>
                      ) : recipes.length > 0 ? (
                        <EntityLinks entities={recipes} />
                      ) : offer ? (
                        furnitureOffer?.page ? <EntityLink entity={furnitureOffer.page} /> : offer.shop
                      ) : exact ? (
                        small(sayLine(exact.short, say, locale as Locale))
                      ) : sourceList.length > 1 ? (
                        small(sourceList.map((label, at) => <span key={at} className="block">{sourceName(label)}</span>))
                      ) : (
                        localize(obtained!.value, locale)
                      ),
                  },
                ]
              : []),
            ...listingRow(),
            ...sizeRow,
            ...sellRow(entity.sellPrice),
          ])}
        />
      );
      lead.push(...sourceLead(recipes));
      const asked = furnitureRequests(await getDataTable(REQUESTS_TABLE).catch(() => null)).find((request) => countsFor(entity, request));
      const asker = asked ? await resolveRef({ kind: "neighbor", id: asked.neighbor }) : null;
      if (asked && asker) {
        const voice = say("bondQuests.requestCounts");
        lead.push(
          <Spoken locale={voice.locale}>
            {voice.t.rich("bondQuests.requestCounts", {
              neighbor: () => (
                <Link href={`${entityHref(asker)}#${requestAnchor(asked)}`} className="link tap">
                  {localize(asker.name, voice.locale)}
                </Link>
              ),
              request: localize(asked.request, voice.locale),
            })}
          </Spoken>,
        );
      }
      const cardUnknown = say("detail.cardUnknown");
      const learnedLine = (recipe: Recipe): ReactNode => {
        const card = cardSource(recipe);
        if (recipe.unlock.value !== null || card) {
          return (
            <p className="mt-2.5 text-small">
              <span className="font-extrabold">{s.learnedFrom}:</span>{" "}
              {recipe.unlock.value !== null ? <LocalizedField field={recipe.unlock} /> : localize(card?.value, locale)}
            </p>
          );
        }
        const cameFrom = (entity.sources?.value ?? []).some((line) => line.type !== CRAFTING_SOURCE);
        if (!isInspoCard(recipe) || listings.length > 0 || obtained || cameFrom) return null;
        return (
          <p className="mt-2.5 text-small">
            <Spoken locale={cardUnknown.locale}>{cardUnknown.t("detail.cardUnknown")}</Spoken>
          </p>
        );
      };
      const dyeable = ownMentions.some((mention) => mention.key === DYEING_TABLE);
      const dyeingFacts = async (): Promise<DyeingFact[]> => {
        const [rules, shops] = await Promise.all([dyeRules(), getDataTable(SHOP_TABLE).catch(() => null)]);
        const cost = localize(rules.get("Cost"), locale);
        const steps = ["Where", "How"].map((topic) => localize(rules.get(topic), locale)).filter(Boolean).join(" ");
        const how = say("detail.dyeHow", "detail.dyeSteps");
        const can = shops?.sections
          .flatMap((section) => section.rows)
          .flatMap((row) => (Array.isArray(row.item) ? row.item : []))
          .find((item) => item.name.eng === DYE_NAME);
        const offer = seedListings(shops, DYE_NAME, locale as Locale)[0]?.offer;
        const seller = offer && allShops.find((shop) => shop.stock && offer.sectionId.startsWith(shop.stock.prefix));
        return [
          {
            id: "how",
            label: <Spoken locale={how.locale}>{how.t("detail.dyeHow")}</Spoken>,
            body: (
              <>
                {how.locale === locale || !steps ? <Spoken locale={how.locale}>{how.t("detail.dyeSteps")}</Spoken> : steps}{" "}
                <Link href={DYEING_HOME} className="link tap">
                  {t("rulesJump.dyeing")}
                </Link>
              </>
            ),
          },
          ...(cost ? [{ id: "cost", label: t("detail.dyeCost"), body: cost }] : []),
          ...(can && offer
            ? [
                {
                  id: "cans",
                  label: localize(can.name, locale),
                  body: t.rich("detail.soldAt", {
                    shop: () => (seller ? <EntityLink entity={seller} /> : offer.shop),
                    price: format.number(offer.price),
                    currency: offer.currency,
                    terms: "",
                  }),
                },
              ]
            : []),
        ];
      };
      if (dyeable) hiddenRows.add(DYEING_ROW);
      const palette = extraByLabel.get(DYE_COLORS_ROW)?.value;
      const areas = dyeAreas(localize(palette, locale));
      const swatches = localize(palette, locale);
      if (hasDyeCode(swatches)) {
        hiddenRows.add(DYE_COLORS_ROW);
        dyeSection = {
          id: "dye-colors",
          title: t("detail.dyeColors"),
          tone: "furniture",
          body: (
            <>
              {areas.length > 0 ? <DyeAreas areas={areas} /> : <DyeColors parts={dyeParts(swatches)} />}
              {dyeable && <DyeingFacts facts={await dyeingFacts()} />}
            </>
          ),
        };
      }
      groups = [
        {
          title: s.details,
          rows: [
            { label: s.category, value: category },
            ...(dyeable
              ? [
                  {
                    label: t("detail.canBeDyed"),
                    value: (
                      <Link href={DYEING_HOME} className="link inline-flex min-h-11 min-w-11 items-center justify-end sm:min-h-6">
                        {t("common.yes")}
                      </Link>
                    ),
                  },
                ]
              : []),
            ...(ownSet
              ? [{ label: s.set, value: <EntityLink entity={ownSet} /> }]
              : entity.setTheme.value
                ? [{ label: s.set, value: <Value field={entity.setTheme} /> }]
                : []),
            ...sizeRow,
            ...listingRow(),
            ...sellRow(entity.sellPrice),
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
      const sources = new Map(
        await Promise.all(
          [...new Map(crafting.flatMap(({ materials }) => materials.items).map((item) => [item.id, item])).values()].map(
            async (item) => [item.id, await sourceLine(item)] as const,
          ),
        ),
      );
      const craftBody = (recipe: Recipe, materials: Materials) =>
        materials.items.length === 0 ? (
          quiet(s.noMaterials)
        ) : (
          <CraftPlan
            recipe={recipe.id}
            name={localize(recipe.name, locale)}
            worth={materials.worth}
            worthLabel={s.materialsWorth}
            currency={dough}
            rows={materials.items.map((item) => ({
              key: item.id,
              name: <EntityLink entity={item} icon />,
              from: sources.get(item.id) ?? null,
              qty: materials.qty[item.id],
            }))}
          />
        );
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
                  {craftBody(recipe, materials)}
                  {recipe.outputQty > 1 && (
                    <p className="mt-2.5 text-small">
                      <span className="font-extrabold">{s.makes}:</span> ×{recipe.outputQty}
                    </p>
                  )}
                  {learnedLine(recipe)}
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
                  {craftBody(recipe, materials)}
                  {learnedLine(recipe)}
                </Fragment>
              )),
      });
      sections.push(...(await familySection(entity)));
      leadNote = await familyLink(entity);
      const room = await roomLine(entity.id);
      if (room) lead.push(room);
      break;
    }

    case "recipe": {
      const [output, materials] = await Promise.all([
        entity.output ? resolveRef(entity.output) : Promise.resolve(null),
        resolveMaterials(entity.materials),
      ]);
      const ownDish = isDish(entity) ? (entity.dish ?? null) : null;
      const dish = ownDish ? { ...ownDish, slots: mergeSlots(ownDish.slots) } : null;
      const [cookingGuide, cookingTable] = dish
        ? await Promise.all([getGuide(COOKING_TABLE), getDataTable(COOKING_TABLE)])
        : [null, null];
      const cookingSections = dish
        ? await dishCookingSections(
            dishCooking(cookingTable, entity.id, locale as Locale),
            locale as Locale,
            await sameEffectRows(cookingTable),
          )
        : [];
      const feastTable = isDish(entity) ? (cookingTable ?? (await getDataTable(COOKING_TABLE).catch(() => null))) : null;
      const feast = feastPage(feastTable, entity.id);
      const giftSection = ownDish
        ? await giftsSection(dishTags(dishIndex(cookingTable, locale as Locale).get(entity.id)?.type.key, ownDish.slots))
        : [];
      if (giftSection.length > 0) shown = shown.filter((relation) => relation !== "lovedBy" && relation !== "likedBy");
      const source = (entity.extra ?? []).find((row) => row.label.eng === OBTAINED_ROW);
      const tastes = (Array.isArray(entity.taste) ? entity.taste : []).filter((each) => each in s.tastes);
      const slots = dish ? dish.slots.map((slot) => localize(slot.label, locale)) : [];
      const cookware = dish ? localize(dish.cookware, locale) : "";
      const slotList = new Intl.ListFormat(HTML_LANG[locale], { type: "conjunction" }).format(slots);
      if (feast) {
        const voice = say("feast.lead");
        const chef = say("feast.needsChef");
        lead.push(
          <Spoken key="feast" locale={voice.locale}>
            {voice.t.rich("feast.lead", { ...rich, name: localize(entity.name, voice.locale), type: localize(feast.type, voice.locale) })}
          </Spoken>,
        );
        if (feast.chef !== null) {
          lead.push(<Spoken key="chef" locale={chef.locale}>{chef.t("feast.needsChef", { level: feast.chef })}</Spoken>);
        }
      } else lead.push(
        dish
          ? slots.length === 0
            ? t.rich("detail.lead.dishPlain", { ...rich, name })
            : cookware
              ? t.rich("detail.lead.dishIn", { ...rich, name, slots: slotList, cookware })
              : t.rich("detail.lead.dish", { ...rich, name, slots: slotList })
          : output
            ? t.rich("detail.lead.recipe", { ...rich, name, output: () => <EntityLink entity={output} /> })
            : t.rich(isDish(entity) ? "detail.lead.dishPlain" : "detail.lead.recipePlain", { ...rich, name }),
      );
      if (dish && !feast) {
        lead.push(...(await dishSentences(dish, locale as Locale)));
        shown = shown.filter((relation) => relation !== "cookedWith");
      }
      lead.push(...saying(written));
      const worked = rowOf(entity, WORKED_ROW);
      const ingredientsFrom = dish
        ? await ingredientSources(
            dish.slots.flatMap((slot) => slot.options.map((option) => option.name.eng ?? "")),
            locale as Locale,
          )
        : undefined;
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
                  ? [{ label: localize(station.label, locale), icon: "pot" as const, value: localize(station.value, locale) }]
                  : cookware
                    ? [{ label: s.cookedIn, icon: "pot" as const, value: cookware }]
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
              facts={leadFacts(
                entity.unlock.value !== null || source
                  ? [
                      {
                        label: s.learnedFrom,
                        value:
                          entity.unlock.value !== null ? (
                            <LocalizedField field={entity.unlock} />
                          ) : (
                            localize(source!.value, locale)
                          ),
                      },
                    ]
                  : [],
              )}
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
            ...(materials.worth !== null
              ? [{ label: s.materialsWorth, value: `${format.number(materials.worth)} ${t("profit.dough")}` }]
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
      if (feast) {
        const any = say("feast.cookAny");
        const level = say("detail.strip.chefOrHigher");
        leadBlock = strip([
          {
            label: s.acquisition.furniture,
            icon: "pot",
            value: <Spoken locale={any.locale}>{any.t("feast.cookAny", { type: localize(feast.type, any.locale) })}</Spoken>,
          },
          ...(feast.chef === null
            ? []
            : [
                {
                  label: t("detail.strip.chefLevel"),
                  icon: "star" as const,
                  value: <Spoken locale={level.locale}>{level.t("detail.strip.chefOrHigher", { level: feast.chef })}</Spoken>,
                },
              ]),
          ...(feast.price === null ? [] : [{ label: s.sellPrice, icon: "coin" as const, value: <DoughAmount amount={feast.price} /> }]),
          ...(feast.strength === null
            ? []
            : [
                {
                  label: t("detail.strip.strength"),
                  icon: "leaf" as const,
                  value: <span className="tabular-nums">{format.number(feast.strength)}</span>,
                },
              ]),
        ]);
        if (feast.strength !== null) hiddenRows.add(BASE_STRENGTH_ROW);
        const listed = feastDishes(dishIndex(feastTable, locale as Locale), feast.typeKey, entity.id);
        const pages = new Map(
          (await resolveRefs(listed.map(({ id }) => ({ kind: "recipe" as const, id }))).catch(() => [])).map((page) => [page.id, page]),
        );
        const names = new Map([...pages].map(([id, page]) => [id, localize(page.name, locale)]));
        const dishes = listed.filter(({ id }) => pages.has(id)).sort(byChefThenName(names, HTML_LANG[locale]));
        sections.push({ id: "feast", title: t("feast.howTitle"), tone: "recipes", body: <FeastHow feast={feast} say={say} /> });
        if (dishes.length > 0) {
          sections.push({
            id: "dishes",
            title: t("feast.dishesTitle"),
            jump: t("feast.dishesJump"),
            tone: "recipes",
            body: <DishFactRows dishes={dishes} pages={pages} />,
          });
        }
        sections.push(...giftSection);
      } else sections.push(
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
                title: t("dish.ingredientsTitle"),
                tone: "recipes" as const,
                body: (
                  <>
                    <DishIngredients dish={dish} locale={locale as Locale} say={say} sources={ingredientsFrom} />
                    {worked && (
                      <p className="mt-4 max-w-measure border-t border-line pt-3">
                        <b className="font-extrabold">{localize(worked.label, locale)}:</b>{" "}
                        <span lang={english(worked.value) ? "en" : undefined}>{localize(worked.value, locale)}</span>
                      </p>
                    )}
                    <DishFills dish={dish} say={say} />
                    <p className="mt-3">
                      <Link href="/recipes#cook" className="link tap font-extrabold">
                        {t("dish.canIMake")}
                      </Link>
                    </p>
                  </>
                ),
              },
              ...cookingSections.filter((section) => section.id === "effect"),
              ...giftSection,
              ...cookingSections.filter((section) => section.id !== "effect"),
              {
                id: "related",
                title: t("dish.relatedTitle"),
                tone: "recipes" as const,
                body: (
                  <>
                    <DishLinks entities={dish.related} locale={locale as Locale} />
                    <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1">
                      {cookingGuide && (
                        <Link href={`/guides/${cookingGuide.slug}`} className="link tap font-extrabold">
                          {localize(cookingGuide.name, locale)}
                        </Link>
                      )}
                      <Link href="/recipes#cook" className="link tap font-extrabold">
                        {t("recipeFinder.title")}
                      </Link>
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
            ...added,
          ],
        },
        {
          title: s.livesTitle,
          rows: living.map((group) => ({ label: group.title, value: group.entities.length })),
        },
      ];
      const galaxy = GALAXIES.find((each) => each === entity.slug);
      const isletTable = galaxy ? await getDataTable(ISLET_TABLE).catch(() => null) : null;
      const isletCount = galaxy
        ? (await listEntities("islet").catch(() => [])).filter((islet) => isletGalaxy(isletTable, islet) === galaxy).length
        : 0;
      const fruitPage = fruit?.value.eng ? await findByEnglishName(["crop", "forage", "item"], fruit.value.eng) : null;
      leadBlock = strip([
        ...(fruit
          ? [
              {
                label: t("detail.strip.localFruit"),
                icon: "leaf" as const,
                value: fruitPage ? <EntityLink entity={fruitPage} /> : localize(fruit.value, locale),
              },
            ]
          : []),
        ...(critters.length > 0
          ? [
              {
                label: t("detail.strip.creatures"),
                icon: "star" as const,
                value: (
                  <a href="#lives" className="link tap tap-flat tabular-nums">
                    {format.number(critters.filter((each) => each.kind === "critter").length)}
                  </a>
                ),
              },
            ]
          : []),
        ...(isletCount > 0
          ? [
              {
                label: t("detail.strip.islets"),
                icon: "pin" as const,
                value: (
                  <Link href={`/islets?galaxy=${galaxy}`} className="link tap tap-flat tabular-nums">
                    {format.number(isletCount)}
                  </Link>
                ),
              },
            ]
          : []),
      ]);
      if (leadBlock && fruit) hiddenRows.add(FRUIT_ROW);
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
      if (living.length > 0) {
        sections.push({
          id: "lives",
          title: s.livesTitle,
          tone: "gallery",
          body: living.map((group) => (
            <Fragment key={group.key}>
              <SubHeading count={group.entities.length}>{group.title}</SubHeading>
              <RelRow entities={group.entities.slice(0, LIVING_PREVIEW)} />
              {group.entities.length > LIVING_PREVIEW && (
                <p className="mt-2.5">
                  <Link
                    href={`/gallery?planet=${encodeURIComponent(entity.slug)}&type=${omnidexTabForType(group.key)}`}
                    className="link inline-flex min-h-11 items-center font-extrabold"
                  >
                    {t("detail.seeAllLiving", { count: group.entities.length, group: group.key, place: name })}
                  </Link>
                </p>
              )}
            </Fragment>
          )),
        });
      }
      sections.push(
        ...(await planetSections(entity.name.eng, locale as Locale)).map((planet) => ({
          ...planet,
          tone: "starsea" as const,
        })),
      );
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
                <Link key={each.key} href={classHref(each.key)} className="link tap">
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
    sections.push(...(await dishesSection(dishes)));
  }
  const onIslets = linked("onIslets");
  const namesIslets = entity.kind === "critter";
  if (mergedIslets) shown = shown.filter((relation) => relation !== "onIslets");
  const infoboxEnglish = new Set((entity.extra ?? []).map((row) => row.label.eng ?? ""));
  if (comesFrom) shown = shown.filter((relation) => relation !== "onIslets");
  const mentions = ownMentions
    .filter((mention) => !REPEATED_ON_ENTRY.has(mention.key))
    .filter(
      (mention) =>
        !comesFrom ||
        (mention.key !== "islets" && !WHERE_SECTIONS.has(`${mention.key}/${mention.section.id}`)),
    )
    .filter((mention) => {
      const twins = INFOBOX_TWINS[`${mention.key}/${mention.section.id}`];
      return !twins || !twins.every((label) => infoboxEnglish.has(label));
    })
    .filter((mention) => !(exact && exactSource([mention], entity.id)))
    .filter((mention) => !(mergedIslets && mention.key === "islets"))
    .filter((mention) => !(catchingShown && mention.key === CATCHING_TABLE))
    .filter((mention) => !(seasonShown && mention.key === SEASON_TABLE))
    .filter((mention) => !(shakenShown && `${mention.key}/${mention.section.id}` === SHAKING_SECTION))
    .filter((mention) => !(mention.key === COOKING_TABLE && isDish(entity)))
    .flatMap((mention) => {
      if (mention.key !== "islets" || namesIslets) return [mention];
      const rows = rowsWithoutPage(mention.rows, [...onIslets, ...linked("encounterAt")]);
      return rows.length > 0 ? [{ ...mention, rows }] : [];
    });
  mentions.splice(
    0,
    mentions.length,
    ...mentions.map((mention) =>
      namesFinishedLevel(mention, (level, next) => t("detail.farmingLevel", { level, next })),
    ),
  );
  const shakenAt = mentions.findIndex((mention) => `${mention.key}/${mention.section.id}` === SHAKING_SECTION);
  if (shakenAt >= 0) {
    hiddenRows.add(SHAKING_ROW);
    mentions[shakenAt] = linkFruit(mentions[shakenAt], await Promise.all(FRUIT_KINDS.map((kind) => listEntities(kind))).then((lists) => lists.flat()));
  }
  const gradesAt = mentions.findIndex((mention) => mention.key === CROP_GRADES_TABLE);
  if (gradesAt >= 0) mentions[gradesAt] = gradeMention(mentions[gradesAt], await getDataTable(CROP_GRADES_TABLE));
  const colorsAt = mentions.findIndex((mention) => mention.key === "farming" && mention.section.id === "radiant-colors");
  const radiantRows = gradesAt >= 0 && colorsAt >= 0 ? mentions[colorsAt].rows : undefined;
  if (radiantRows) mentions.splice(colorsAt, 1);
  const yieldAt = mentions.findIndex((mention) => mention.key === "farming" && mention.section.id === YIELD_SECTION);
  const gap = yieldAt >= 0 ? yieldGap(mentions[yieldAt].rows) : null;
  if (gap) {
    const voice = say("greennote.yieldGap");
    mentions[yieldAt] = { ...mentions[yieldAt], intro: { [voice.locale]: voice.t("greennote.yieldGap", { ...gap }) } };
  }
  const isletRows = mentions.filter((mention) => mention.key === "islets").flatMap((mention) => mention.rows);
  const setMentions = mentions.filter((mention) => SET_TABLES.has(mention.key));
  const sketches = entity.kind === "furniture" ? await furnitureSketches(locale as Locale) : new Map<string, FurnitureSketch>();
  const givenByNeighbor = shortSource(sketches.get(entity.id)?.source ?? "");
  const namesNeighbors =
    (givenByNeighbor && "neighbor" in givenByNeighbor) ||
    [...sketches.values()].some(({ way }) => way?.type === "source" && way.short && "neighbor" in way.short);
  const allNeighbors = namesNeighbors
    ? await listEntities("neighbor").catch(() => [])
    : [];
  const sourceWords = ({ label, labelKey, short }: Extract<WayToGet, { type: "source" }>, voice: Voice): string => {
    if (!short) return voice.locale === locale ? label : labelKey;
    if (!("neighbor" in short)) return voice.t(`detail.sourceShort.${short.key}`);
    const giver = allNeighbors.find((each) => each.name.eng === short.neighbor);
    return voice.t(`detail.sourceShort.${short.key}`, {
      name: giver ? localize(giver.name, voice.locale) : short.neighbor,
    });
  };
  const racks = exact?.rackSales === undefined ? new Map<string, SaidLine>() : await rackLines();
  const wayFact = (id: string): ReactNode => {
    const rack = racks.get(id);
    if (rack) return sayLine(rack, say, locale as Locale);
    const way = sketches.get(id)?.way;
    if (!way) return null;
    if (way.type === "craft") return t("detail.craft");
    if (way.type === "source") return sourceWords(way, say(`detail.sourceShort.${way.short?.key ?? "glenn"}`));
    return way.dough ? <DoughAmount amount={way.amount} /> : `${format.number(way.amount)} ${way.currency}`;
  };
  const setIds = entity.kind === "furniture" ? setMentions.flatMap((mention) => rowRefs(mention.rows)) : [];
  const sameSource = entity.kind === "furniture" && !earnedRack ? fromSameSource(sketches, entity.id, setIds) : null;
  const ownSource = entity.kind === "furniture" ? entity.sources?.value?.[0]?.label : undefined;
  const sourceNode = (spoken: Locale = locale as Locale, inSentence = false): ReactNode => {
    const href = sourceHref(sameSource?.source ?? "");
    const short = shortSource(sameSource?.source);
    const giver = short && "neighbor" in short ? allNeighbors.find((each) => each.name.eng === short.neighbor) : undefined;
    const target = giver ? entityHref(giver) : href;
    const words =
      inSentence && giver && short?.key === "gift" ? localize(giver.name, spoken) : firstSource(localize(ownSource, spoken));
    return target ? (
      <Link href={target} className="link tap">
        {words}
      </Link>
    ) : (
      words
    );
  };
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
      const scene = sceneOf(page);
      const sceneVoice = say("detail.setScene.alt", "detail.setScene.caption");
      const items = Array.isArray(row.pieces) ? row.pieces : [];
      const others = items.flatMap((item) => (item.ref ? (pieceById.get(item.ref) ?? []) : []));
      const worn = items.flatMap((item) => clothingNumber(item.ref) ?? []);
      const wholeSet = [...new Set([entity.id, ...others.map((other) => other.id)])];
      if (others.length === 0 && (kind !== "outfit-set" || worn.length === 0)) return;
      const total = setCost(
        wholeSet.map((id) => {
          const way = sketches.get(id)?.way;
          if (way?.type === "source") return { ...way, label: sourceWords(way, setVoice) };
          return way?.type === "price" && setVoice.locale !== locale ? { ...way, currency: counted(way.currencyKey) } : way;
        }),
      );
      const cardsVoice = say(...ONE_SOURCE_SENTENCES);
      const oneSource =
        sameSource?.wholeSet && total.crafted > 0
          ? cardsVoice.t.rich(total.crafted === total.count ? "detail.setCardsFrom" : "detail.setOneSource", {
              count: total.count,
              source: () => sourceNode(cardsVoice.locale, true),
            })
          : null;
      const cost = oneSource && total.sold === 0 ? oneSource : costWords(total, setVoice);
      sections.push({
        id: at === 0 ? "set" : `set-${at + 1}`,
        title,
        heading: page ? (
          <Link href={entityHref(page)} className="link tap text-ink! decoration-section-bright">
            {title}
          </Link>
        ) : undefined,
        tone: KIND_SEGMENT[kind],
        body: (
          <>
            {scene && page && (
              <figure className="mb-4 max-w-[40rem]">
                <SceneArt
                  scene={scene}
                  alt={sceneVoice.t("detail.setScene.alt", { set: localize(page.name, sceneVoice.locale) })}
                  sizes="(min-width: 44rem) 40rem, 100vw"
                  eager={false}
                  className="rounded-panel"
                />
                <figcaption className="prose-links mt-1.5 text-small text-muted">
                  <Spoken locale={sceneVoice.locale}>
                    {sceneVoice.t.rich("detail.setScene.caption", { set: () => <EntityLink entity={page} spoken={sceneVoice.locale} /> })}
                  </Spoken>
                </figcaption>
              </figure>
            )}
            {kind === "furniture-set" && sketches.size > 0 && others.length > 0 && (
              <p className="prose-links mb-3 text-small">
                {cost}
                <WhenSignedIn>
                  {cost && " · "}
                  {t.rich("detail.setFound", { count: wholeSet.length, found: () => <FoundCount ids={wholeSet} /> })}
                </WhenSignedIn>
              </p>
            )}
            {others.length > 0 && (
              <RelRow
                entities={others}
                facts={Object.fromEntries(others.map((other) => [other.id, [wayFact(other.id)].filter(Boolean)]))}
                cutoff={kind === "furniture-set" ? TILE_CUTOFF : undefined}
              />
            )}
            {sameSource?.wholeSet && total.sold > 0 && (
              <p className="prose-links mt-3 text-small">
                {cardsVoice.t.rich("detail.setOneSource", { source: () => sourceNode(cardsVoice.locale, true) })}
              </p>
            )}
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
  if (entity.kind === "furniture" && setMentions.length === 0 && !entity.setTheme.value && linked("partOf").length === 0) {
    const similar = similarFurniture(sketches, entity.id);
    const unseen = similar?.others.filter((each) => !compared.has(each.id)) ?? [];
    const picked = unseen.slice(0, isCut(unseen.length, TILE_CUTOFF) ? TILE_CUTOFF : undefined);
    const pieces = await resolveRefs(picked.map((each) => ({ kind: "furniture" as const, id: each.id }))).catch(() => []);
    for (const { id } of pieces) compared.add(id);
    if (similar && pieces.length > 0) {
      const listHref = tagHref(similar.type, "furniture");
      sections.push({
        id: "more-like-this",
        title: t("detail.moreLikeThis"),
        tone: "furniture",
        body: (
          <>
            <RelRow
              entities={pieces}
              facts={Object.fromEntries(
                pieces.map((piece) => {
                  const size = sketches.get(piece.id)?.size;
                  return [piece.id, [size ? unbroken(`${size} ${s.tiles}`) : null, wayFact(piece.id)].filter(Boolean)];
                }),
              )}
            />
            {listHref && isCut(unseen.length, TILE_CUTOFF) && (
              <p className="mt-3">
                <Link href={listHref} className="link inline-flex min-h-11 items-center font-extrabold">
                  {t("dish.seeAll", { count: similar.total })}
                </Link>
              </p>
            )}
          </>
        ),
      });
    }
  }
  if (entity.kind === "clothing") {
    const boxes = ownMentions
      .filter((mention) => mention.key === SHOP_TABLE && mention.section.id === BOX_SECTION)
      .flatMap((mention) => mention.rows.flatMap((row) => rowItems(row, "box")));
    const wardrobe = await clothingSketches(locale as Locale);
    const inSet = new Set([entity.id, ...setMentions.flatMap((mention) => rowRefs(mention.rows))]);
    if (setMentions.length === 0) {
      const alike = sameType(wardrobe, entity.id);
      const matches = alike ? alike.others.slice(0, isCut(alike.others.length, TILE_CUTOFF) ? TILE_CUTOFF : undefined) : goesWith(wardrobe, entity.id);
      const pieces = await resolveRefs(matches.map((each) => ({ kind: "clothing" as const, id: each.id }))).catch(() => []);
      const listHref = alike ? tagHref(alike.type, "clothing") : null;
      const worn = [entity.id, ...pieces.map((piece) => piece.id)].flatMap((id) => clothingNumber(id) ?? []);
      const fact = (piece: Entity): ReactNode => {
        const sketch = wardrobe.find((each) => each.id === piece.id);
        if (!sketch) return null;
        if (!alike) return s.clothingCategory[sketch.category];
        const { way } = sketch;
        if (way?.type === "price") return `${format.number(way.amount)} ${way.currency}`;
        return way?.type === "source" ? (way.short && !("neighbor" in way.short) ? t(`detail.sourceShort.${way.short.key}`) : way.label) : null;
      };
      if (pieces.length > 0) {
        sections.push({
          id: alike ? "more-like-this" : "goes-with",
          title: t(alike ? "detail.moreLikeThis" : "detail.goesWith"),
          tone: "clothing",
          body: (
            <>
              <RelRow
                entities={pieces}
                facts={Object.fromEntries(pieces.map((piece) => [piece.id, [fact(piece)].filter(Boolean)]))}
              />
              {alike && listHref && isCut(alike.others.length, TILE_CUTOFF) && (
                <p className="mt-3">
                  <Link href={listHref} className="link inline-flex min-h-11 items-center font-extrabold">
                    {t("dish.seeAll", { count: alike.others.length + 1 })}
                  </Link>
                </p>
              )}
              {!alike && worn.length > 1 && (
                <p className="mt-3">
                  <Link href={studioHref(worn)} className="link inline-flex min-h-11 items-center font-extrabold">
                    {t("detail.tryTogether")}
                  </Link>
                </p>
              )}
            </>
          ),
        });
      }
    }
    const shopTable = boxes.length > 0 ? await getDataTable(SHOP_TABLE).catch(() => null) : null;
    const boxPages = await resolveRefs(
      boxes.flatMap((box) => (box.ref ? [{ kind: "item" as const, id: box.ref }] : [])),
    ).catch(() => []);
    const costs = say("detail.boxCosts");
    const boxOffers = listingsFromTable(withItemRefs(shopTable, boxPages), locale as Locale);
    for (const [at, box] of boxPages.entries()) {
      const contents = boxContents(shopTable, box.id).filter((held) => !inSet.has(held.id));
      const pieces = await resolveRefs(
        contents.map(({ id }) => ({ kind: id.split(".")[0] as Entity["kind"], id })),
      ).catch(() => []);
      if (pieces.length === 0) continue;
      const price = boxOffers.get(box.id)?.[0];
      const chances = new Map(contents.map((held) => [held.id, held.chance]));
      sections.push({
        id: at === 0 ? "same-box" : `same-box-${at + 1}`,
        title: t("detail.sameBox"),
        tone: "clothing",
        body: (
          <>
            {price && (
              <p className="prose-links mb-3 text-small">
                {costs.t.rich("detail.boxCosts", {
                  box: () => <EntityLink entity={box} spoken={costs.locale} />,
                  price: costs.format.number(price.price),
                  currency: costs.locale === locale ? price.currency : counted(price.currencyKey),
                })}
              </p>
            )}
            <RelRow
              entities={pieces}
              cutoff={TILE_CUTOFF}
              facts={Object.fromEntries(
                pieces.map((piece) => {
                  const chance = chances.get(piece.id);
                  return [
                    piece.id,
                    chance == null ? [] : [format.number(chance / 100, { style: "percent", maximumFractionDigits: 1 })],
                  ];
                }),
              )}
            />
          </>
        ),
      });
    }
  }
  if (entity.kind === "furniture" || entity.kind === "clothing") {
    const gifts = await giftsSection(giftTags(entity));
    if (gifts.length > 0) {
      sections.push(...gifts);
      shown = shown.filter((relation) => relation !== "lovedBy" && relation !== "likedBy");
    }
  }
  const usedInRows = async (recipes: readonly Entity[]) => {
    const totals = say("detail.usedInTotal");
    const amounts = recipes.flatMap((recipe) => {
      const amount = recipe.kind === "recipe" ? recipe.materials.find((each) => each.item.id === entity.id)?.qty : undefined;
      return amount === undefined ? [] : [{ recipe: recipe as Recipe, amount }];
    });
    if (amounts.length === 0 || amounts.length < recipes.length) return null;
    const made = await resolveRefs(amounts.flatMap(({ recipe }) => (recipe.output ? [recipe.output] : [])));
    const byId = new Map<string, Entity>(made.map((piece) => [piece.id, piece]));
    const rows = amounts
      .map(({ recipe, amount }) => ({ piece: byId.get(recipe.output?.id ?? "") ?? recipe, amount }))
      .sort(
        (a, b) =>
          b.amount - a.amount || localize(a.piece.name, locale).localeCompare(localize(b.piece.name, locale), HTML_LANG[locale]),
      );
    return (
      <>
        <Para>
          {totals.t("detail.usedInTotal", {
            count: rows.length,
            total: totals.format.number(rows.reduce((sum, row) => sum + row.amount, 0)),
            name: localize(entity.name, totals.locale),
          })}
        </Para>
        <FactRows
          compared
          cutoff={USED_IN_CUTOFF}
          rows={rows.map(({ piece, amount }) => ({
            entity: piece,
            end: <span className="tabular-nums">×{format.number(amount)}</span>,
          }))}
        />
      </>
    );
  };
  for (const relation of shown) {
    const entities =
      relation === "onIslets" && namesIslets
        ? isletsWithoutRow(onIslets, isletRows)
        : linked(relation);
    if (entities.length === 0) continue;
    const classes = relation === "cookedWith" ? groupByClass(entities) : [];
    const amounts = relation === "usedIn" ? await usedInRows(entities) : null;
    sections.push({
      id: `rel-${relation}`,
      title: t(`relation.${relation}`),
      tone: relation === "partOf" ? KIND_SEGMENT[entities[0].kind] : RELATION_TONE[relation],
      body:
        classes.length > 1 ? (
          classes.map((group) => (
            <Fragment key={group.key}>
              <SubHeading count={group.creatures.length}>
                <Link href={classHref(group.key)} className="link tap">
                  {localize(group.name, locale)}
                </Link>
              </SubHeading>
              <RelRow entities={group.creatures} />
            </Fragment>
          ))
        ) : (
          (amounts ?? <RelRow entities={entities} />)
        ),
    });
  }
  const alsoFromSource = sameSource?.others.filter((each) => !compared.has(each.id)) ?? [];
  if (alsoFromSource.length >= FEWEST_FROM_SOURCE) {
    const [pieces, sets] = await Promise.all([
      resolveRefs(alsoFromSource.map((each) => ({ kind: "furniture" as const, id: each.id }))).catch(() => []),
      listEntities("furniture-set").catch(() => []),
    ]);
    const setNames = new Map(sets.map((set) => [set.name.eng ?? "", localize(set.name, locale)]));
    if (pieces.length > 0) {
      sections.push({
        id: "same-source",
        title: t("detail.sameSource"),
        tone: "furniture",
        body: (
          <>
            <p className="prose-links mb-3 text-small">
              {t.rich("detail.sameSourceFrom", { label: s.acquisition.furniture, source: () => sourceNode() })}
            </p>
            <RelRow
              entities={pieces}
              cutoff={TILE_CUTOFF}
              facts={Object.fromEntries(
                pieces.map((piece) => {
                  const set = sketches.get(piece.id)?.set;
                  return [piece.id, set ? [setNames.get(set) ?? set] : []];
                }),
              )}
            />
          </>
        ),
      });
    }
  }
  if (entity.kind === "furniture") {
    const vignettes = fittingVignettes(await getDataTable(VIGNETTES_TABLE).catch(() => null), entity, locale as Locale);
    if (vignettes.length > 0) {
      sections.push({
        id: "vignettes",
        title: t("detail.vignettes"),
        jump: t("nav.vignettes"),
        tone: "furniture",
        body: <VignetteFits vignettes={vignettes} />,
      });
    }
  }
  if (dyeSection) sections.push(dyeSection);
  const routine =
    entity.kind === "neighbor" ? await getDataTable(ROUTINE_TABLE) : null;
  const ownRoutine = routine?.sections.find(
    (section) => section.id === `neighbor-${entity.id.split(".")[1]}`,
  );
  if (routine && ownRoutine) {
    mentions.unshift({
      key: ROUTINE_TABLE,
      title: routine.title,
      section: { id: ownRoutine.id, title: entity.name, columns: ownRoutine.columns },
      rows: ownRoutine.rows,
    });
  }
  if (entity.kind === "neighbor") {
    mentions.push(...(await hostedMentions(entity.id, getDataTable, mentions)));
    mentions.splice(0, mentions.length, ...withoutPlannerRepeats(mentions));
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
    const requested = mentions
      .filter((mention) => mention.key === REQUESTS_TABLE)
      .flatMap((mention) => mention.rows.flatMap((row) => furnitureRequest(row) ?? []))
      .find((request) => request.neighbor === entity.id);
    const asked = requested
      ? await requestBlock(requested, allShops, locale as Locale, say, { craft: t("detail.craft"), tiles: s.tiles })
      : null;
    const ctx: DataPartContext = {
      ...(requested && asked
        ? {
            request: {
              hrefOf: (row) => (furnitureRequest(row)?.slug === requested.slug ? `#${requestAnchor(requested)}` : null),
              body: asked,
            },
          }
        : {}),
      entity,
      locale: locale as Locale,
      lookup: (id) => byId.get(id),
      named: (englishName) => byName.get(englishName),
      sets: linked("partOf"),
      islets: onIslets,
      number: new Intl.NumberFormat(HTML_LANG[locale as Locale]),
      radiant: radiantRows,
      words: {
        favoredBy: (color) => t("data.favoredBy", { color: color.toLocaleLowerCase(HTML_LANG[locale as Locale]) }),
        greenmarket: t("data.greenmarket"),
        range: (low, high) => t("data.range", { low, high }),
        anyTime: t("data.anyTime"),
        chapter: (n) => t("data.chapter", { n }),
        seeSet: t("studio.seeSet"),
        everyActivity: t("data.everyActivity"),
        memoCount: (count) => t("data.memoCount", { count }),
        showAnswer: t("data.showAnswer"),
        memosLink: (planet) => (planet ? t("memosPage.allPlanet") : t("memosPage.allOnPage", { name })),
      },
    };
    const tables = new Map<string, DataMention[]>();
    for (const mention of mentions.filter((each) => hasFacts(each, ctx))) {
      const group = BOND_QUEST_TABLES.has(mention.key) ? BOND_QUESTS_ANCHOR : mention.key;
      tables.set(group, [...(tables.get(group) ?? []), mention]);
    }
    const routineLine = (parts: DataMention[]): ReactNode => {
      const spoken = say("detail.routineNow.likely", "detail.routineNow.usual").locale;
      return <RoutineNow habits={habits(parts.flatMap((part) => part.rows), spoken)} spoken={spoken} />;
    };
    const oneRow: { key: string; title: string; href?: string; mentions: DataMention[] }[] = [];
    const omit = { ...leadColumns, ...MARKET_OMIT };
    const tableTitle = (key: string, parts: DataMention[]) => {
      if (isEntryTitle(key)) return t(`data.entryTitle.${key}`);
      const only = parts.length === 1 ? `${key}/${parts[0].section.id}` : "";
      if (only === SHAKING_SECTION) return t("detail.extraLabel.shakingDrops");
      if (key === ACHIEVEMENTS_TABLE && parts.flatMap((part) => groupAchievements(part, locale as Locale)).length === 1) {
        const single = parts[0].section.columns.find((column) => column.key === "name");
        if (single) return localize(single.label, locale);
      }
      return localize(only === SEED_SECTION ? parts[0].section.title : parts[0].title, locale);
    };
    for (const [key, held] of tables) {
      const single = key !== BOND_QUESTS_ANCHOR && held.every((part) => isOneRow(part, entity));
      const parts = single ? held.filter((part) => hasFacts(part, ctx, omit[key])) : held;
      if (parts.length === 0) continue;
      if (single) {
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
            <>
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
              {comesForMeals(entity.id) && (
                <p className="mt-3 max-w-measure text-small">
                  {t.rich("bondQuests.sharedMeal", {
                    name,
                    link: (chunks: ReactNode) => (
                      <Link href={SHARED_MEALS_HREF} className="link">
                        {chunks}
                      </Link>
                    ),
                  })}
                </p>
              )}
            </>
          ),
        });
        continue;
      }
      sections.push({
        id: `data-${key}`,
        title: tableTitle(key, parts),
        tone: KIND_SEGMENT[entity.kind],
        body: (
          <DataParts
            mentions={parts}
            ctx={ctx}
            more={() => t("data.seeTable")}
            intro={key === ROUTINE_TABLE ? routineLine(parts) : undefined}
          />
        ),
      });
    }
    for (const key of tables.keys()) for (const row of INFOBOX_COVERED_BY[key] ?? []) hiddenRows.add(row);
    if (oneRow.length > 0) {
      sections.push({
        id: "extras",
        title: s.extras,
        tone: KIND_SEGMENT[entity.kind],
        body: <OneRowFacts groups={oneRow} ctx={ctx} omit={omit} />,
      });
    }
  }
  if (entity.kind === "clothing" && entity.category === "hair") {
    sections.push({
      id: "hair-dye",
      title: t("detail.hairDyeTitle"),
      tone: KIND_SEGMENT[entity.kind],
      body: (
        <p className="text-small">
          {t("detail.hairDyeBody")}{" "}
          <Link href={HAIR_DYE_HREF} className="link font-extrabold">
            {t("detail.hairDyeLink")}
          </Link>
        </p>
      ),
    });
  }
  if (entity.kind === "neighbor" && entity.slug === MORS_SLUG) {
    sections.push({
      id: "creature-trivia",
      title: t("galleryRules.trivia.title"),
      tone: "neighbors",
      body: (
        <p className="text-small">
          {t("galleryRules.trivia.fromMors")}{" "}
          <Link href={TRIVIA_HREF} className="link font-extrabold">
            {t("galleryRules.trivia.all")}
          </Link>
        </p>
      ),
    });
  }
  if (notes) {
    const written = splitSections(notes);
    const inTheMap = sections.some((section) => section.id === ISLET_MAP)
      ? puzzleSteps(entity.notes ?? {}, locale as Locale)?.id
      : undefined;
    if (written.intro) {
      sections.push({
        id: "notes",
        title: s.notes,
        tone: KIND_SEGMENT[entity.kind],
        body: asWritten(entity.notes, <Markdown>{written.intro}</Markdown>),
      });
    }
    const taken = new Set(sections.map((section) => section.id));
    for (const section of written.sections.filter((each) => each.body && each.id !== inTheMap)) {
      let id = section.id;
      for (let n = 2; taken.has(id); n++) id = `${section.id}-${n}`;
      taken.add(id);
      sections.push({
        id,
        title: section.title,
        tone: KIND_SEGMENT[entity.kind],
        body: asWritten(entity.notes, <Markdown>{section.body}</Markdown>),
      });
    }
  }

  const info =
    entity.kind === "clothing" || entity.kind === "furniture" || entity.kind === "furniture-set"
      ? gameInfo(entity, await tagDictionary(), locale as Locale, s.gameInfo, (value) => format.number(value))
      : null;
  if (info && info.rows.length > 0) {
    groups =
      groups.length > 0
        ? [{ ...groups[0], rows: [...groups[0].rows, ...info.rows] }, ...groups.slice(1)]
        : [{ title: s.details, rows: info.rows }];
  }
  const gameLead = info?.lead ?? null;

  const infoGroups = groups
    .map((group) => ({
      ...group,
      rows: group.rows.filter((row) => !inLead.has(row.label) && !(row.eng && hiddenRows.has(row.eng))),
    }))
    .filter((group) => group.rows.length > 0);
  const leadLines = inLead.has(s.sellPrice)
    ? lead.filter((line) => typeof line !== "string" || !sellsLines.has(line))
    : lead;

  const hasModel = (await getModelIndex()).has(entity.id);
  const opensWithGifts = sections[0]?.id === GIFT_TASTES;
  const detailsBox = (
    <Infobox
      entity={entity}
      groups={infoGroups}
      className={
        opensWithGifts ? "lg:col-start-2 lg:row-span-2 lg:row-start-1" : entity.kind === "neighbor" ? "max-lg:order-first" : "lg:row-span-2"
      }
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
      hasModel={hasModel}
    />
  );
  const sectionBlocks = sections.reduce<Section[][]>((blocks, section) => {
    const before = blocks.at(-1);
    if (section.beside && before?.[0].beside === section.beside) before.push(section);
    else blocks.push([section]);
    return blocks;
  }, []);

  const showBlock = (block: Section[], at: number): ReactNode => {
    const margin = at > 0 ? "mt-10" : "mt-8";
    const own = block.map((section) => (
      <section
        key={section.id}
        id={section.id}
        aria-labelledby={`${section.id}-title`}
        className={cn("min-w-0 scroll-mt-[calc(var(--jump-height,3rem)-0.5rem)]", block.length === 1 && margin)}
      >
        <LeafHeading
          id={`${section.id}-title`}
          title={section.heading ?? section.title}
          tone={section.tone}
          variant="article"
        />
        {section.body}
      </section>
    ));
    return block.length === 1 ? (
      own
    ) : (
      <div key={block[0].beside} className={cn("grid gap-x-8 gap-y-10 lg:grid-cols-2", margin)}>
        {own}
      </div>
    );
  };
  const closing = (
    <>
      {BLUEPRINT_PIECE_KINDS.has(entity.kind) && <UsedInBlueprints piece={entity.id} name={name} />}
      <PrevNext prev={siblings.prev} next={siblings.next} />
    </>
  );

  const bannerArt = entity.kind === "banner" && entity.icon;
  const scene = entity.kind === "furniture-set" ? entity.scene : undefined;
  const describedAs = description && !gameLead && asWritten(entity.description, <Para>{description}</Para>);
  const noHeaderArt = Boolean(bannerArt || scene);
  const customArt = infoArt !== null;
  const hasDetails = infoGroups.some((group) => group.rows.some((row) => !row.signedIn)) || hasModel;
  const signedInDetails = !hasDetails && infoGroups.length > 0;

  return (
    <>
      <div className={cn("band-night", SECTION_CLASS[KIND_SEGMENT[entity.kind]])}>
        <div className="container-page pb-6 sm:pb-8">
          <div className="flex items-center justify-between gap-2">
            <Crumbs entity={entity} />
            <ArticleTabs entity={entity} />
          </div>
          <header
            className={cn(
              "mt-1 grid items-center gap-x-4 gap-y-3 sm:mt-3 sm:gap-x-8",
              noHeaderArt
                ? ""
                : customArt
                  ? "grid-cols-[6.5rem_minmax(0,1fr)] sm:grid-cols-[13rem_minmax(0,1fr)]"
                  : "grid-cols-[5.5rem_minmax(0,1fr)] sm:grid-cols-[10.5rem_minmax(0,1fr)]",
            )}
          >
            {!noHeaderArt && (
              <div
                className={cn(
                  "aspect-square w-full",
                  customArt
                    ? "overflow-hidden rounded-panel bg-raise p-2"
                    : "grid place-items-center rounded-full bg-raise",
                )}
              >
                {customArt ? (
                  infoArt
                ) : (
                  <SpecimenArt source={artSource(entity)} label={name} eager className="size-[84%]" />
                )}
              </div>
            )}
            <div className="@container min-w-0">
              <h1
                className="hyphens-auto text-balance [overflow-wrap:anywhere] max-sm:text-[min(1.75rem,max(1.625rem,calc(100cqi/(var(--word,1)*0.6))))]"
                style={{ "--word": longestWord(name) } as CSSProperties}
              >
                <Hyphenated>{name}</Hyphenated>
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5">
                {chips}
                <EntityNumbers entity={entity} />
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {entity.kind === "planetoid" ? (
                  isStartingPlanet(entity) && <MyPlanetToggle id={entity.id} className="min-h-11" />
                ) : (
                  !UNFOUND_SEGMENTS.includes(entitySegment(entity)) &&
                  (entity.kind === "critter" ? (
                    <CreatureFound id={entity.id} name={name} />
                  ) : (
                    <FoundToggle variant="pill" id={entity.id} kind={entity.kind} name={name} className="min-h-11" />
                  ))
                )}
                {entity.kind === "islet" && tracksChests(entity) && (
                  <IsletChestToggles isletId={entity.id} name={name} variant="pill" />
                )}
                <SharePage title={name} />
              </div>
              {dresser && (
                <p className="mt-1 text-small">
                  <Link
                    href={dressStudioHref(STUDIO_PATH, dresser.slug)}
                    className="link inline-flex min-h-11 items-center gap-1 font-bold"
                  >
                    {t("studio.dress.link", { name })}
                    <ArrowRight aria-hidden className="size-3.5 flex-none" strokeWidth={2.5} />
                  </Link>
                </p>
              )}
              {entity.kind === "critter" && <BiggestCatch creature={entity.id} />}
            </div>
          </header>
          {entity.kind === "critter" && !UNFOUND_SEGMENTS.includes(entitySegment(entity)) && (
            <StarPicker id={entity.id} name={name} className="mt-3" />
          )}
        </div>
      </div>

      <div className={cn("container-page", SECTION_CLASS[KIND_SEGMENT[entity.kind]])}>
        {bannerArt && <BannerArt src={entity.icon!} alt={name} priority className="mt-5" />}
        {gameLead && <div className="pt-5 sm:pt-6">{gameLead}</div>}
        {leadBlock && entity.kind !== "item" && <div className="pt-5 sm:pt-6">{leadBlock}</div>}
        {(sections.length >= 3 || (sections.length > 1 && sections.some(({ id }) => id === ISLET_MAP))) && (
          <OnThisPage
            items={sections.map(({ id, title, jump }) => ({ id, title: jump ?? title }))}
            phoneItem={hasDetails && entity.kind !== "neighbor" ? { id: "details", title: s.details } : undefined}
            className="mt-5 sm:mt-6"
          />
        )}
        <div
          className={cn(
            "grid gap-x-12 gap-y-10 py-8 lg:grid-cols-[minmax(0,1fr)_22.5rem] lg:py-10 xl:gap-x-16",
            (opensWithGifts || entity.kind !== "neighbor") && "lg:grid-rows-[auto_1fr]",
          )}
        >
          <div className="min-w-0">
            {scene && <SceneArt scene={scene} alt={name} className="mb-6 rounded-panel" />}
            {entity.kind === "item" && describedAs}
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
            {leadNote}
            {entity.kind !== "item" && describedAs}
            {entity.kind === "item" && leadBlock && <div className="pt-2">{leadBlock}</div>}
            {entity.kind === "critter" && (
              <CreatureSize
                entityId={entity.id}
                mention={ownMentions.find((mention) => mention.key === SIZE_TABLE)}
                locale={locale as Locale}
                entityName={entity.name.eng}
              />
            )}
            {entity.kind === "critter" && ownMentions.some((mention) => mention.key === TRIVIA_TABLE) && (
              <p className="mt-2 text-small">
                <Link href={triviaHref(entity.slug)} className="link tap font-bold">
                  {t("galleryRules.trivia.more")}
                </Link>
              </p>
            )}
            {(opensWithGifts ? sectionBlocks.slice(0, 1) : sectionBlocks).map(showBlock)}
            {entity.kind === "neighbor" && !opensWithGifts && closing}
          </div>

          {hasDetails ? detailsBox : signedInDetails && <WhenSignedIn>{detailsBox}</WhenSignedIn>}
          {opensWithGifts && (
            <div className="-mt-8 min-w-0">
              {sectionBlocks.slice(1).map(showBlock)}
              {closing}
            </div>
          )}
          {entity.kind !== "neighbor" && <div className="-mt-10 min-w-0 lg:col-start-1">{closing}</div>}
        </div>
      </div>
    </>
  );
}
