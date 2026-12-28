import { getTranslations } from "next-intl/server";
import { getSiteFormatter } from "@/i18n/server-format";
import { voices } from "@/i18n/voices";
import { DEFAULT_LOCALE, HTML_LANG, type Locale } from "@/i18n/locales";
import { getBacklinks, refOf, resolveRef, resolveRefs } from "@/lib/api";
import { getDataTable } from "@/lib/data-tables";
import { feastFacts } from "@/lib/dish-cooking";
import { withRowRefs, zoneCell, zoneRow, zoneSection } from "@/lib/islets";
import { localize } from "@/lib/localize";
import type { LeadLine } from "@/lib/lead-line";
import { oreLead } from "@/lib/ore-lead";
import { articleFor, getWhere, whereRole, type Where } from "@/lib/where";
import type { Entity, Forage, Islet, Localized, Neighbor, Planetoid, Recipe } from "@/types/game-data";
import { writeLine } from "./write-line";
import { fruitLines, plainForageLines } from "./source-lines";
import { NAMED_ISLETS, ORE_SENTENCES, oreSentences } from "./ore-sentences";

const NAMED = 3;
const NAMED_CREATURES = 2;
const REGULAR_GRADE = "Regular";
const OPENS_LATER = /^(after|at|by|during|in|on|once|when|while|with)\b/i;
const HOME_PLANET = /\byour planet\b/i;
const COOKING_TABLE = "cooking";
const CREATURE_GROUPS = ["fish", "bug", "critter"] as const;

export const plainMarkup = { b: (chunks: string) => chunks, i: (chunks: string) => chunks };

function listed(names: readonly string[], locale: Locale, type: "conjunction" | "disjunction" = "conjunction"): string {
  return new Intl.ListFormat(HTML_LANG[locale], { type }).format(names);
}

function factRow(entity: Entity, label: string): { label: Localized; value: Localized } | undefined {
  return (entity.extra ?? []).find((row) => row.label.eng === label);
}

function factText(entity: Entity, label: string, locale: Locale): string {
  return localize(factRow(entity, label)?.value, locale).trim();
}

export function meetsOnYourPlanet(entity: Neighbor): boolean {
  return HOME_PLANET.test(entity.unlock.value?.eng ?? "");
}

function isGraded(entity: Entity): boolean {
  return "cookingGrade" in entity && Boolean(entity.cookingGrade);
}

export function notableSpecialties(specialties: readonly Entity[]): Entity[] {
  const gradedFrom = new Set(
    specialties
      .filter(isGraded)
      .flatMap((each) => ("countsAs" in each ? (each.countsAs ?? []) : []))
      .map((ingredient) => ingredient.name.eng),
  );
  const ordinary = specialties.filter((each) => !isGraded(each));
  const isCrop = (each: Entity) => each.kind === "crop" || gradedFrom.has(each.name.eng);
  return [...ordinary.filter(isCrop), ...ordinary.filter((each) => !isCrop(each))];
}

function zoneLabel(title: string): string {
  const [season, zone, ...more] = title.split(" - ");
  return zone && more.length === 0 ? `${zone} (${season})` : title;
}

export async function isletSentences(entity: Islet, name: string, locale: Locale): Promise<string[]> {
  const [t, neighbor, table] = await Promise.all([
    getTranslations("detail.lead"),
    entity.type === "encounter" && entity.neighbor ? resolveRef(entity.neighbor) : null,
    entity.zone ? getDataTable(entity.zone.table) : null,
  ]);
  const section = zoneSection(table, entity.zone);
  const row = zoneRow(section, entity.name.eng);
  const [creatures, specialties] = await Promise.all([
    resolveRefs(withRowRefs(entity.creatures, row?.creatures)),
    resolveRefs(withRowRefs(entity.specialties, row?.specialties)),
  ]);
  const met = neighbor ? localize(neighbor.name, locale) : "";
  const zone = zoneLabel(localize(zoneCell(section, entity.name.eng) ?? section?.title, locale));
  const opens = locale === DEFAULT_LOCALE ? (entity.unlock.value?.eng ?? "").trim() : "";
  const placed = zone !== "" && !met && locale === DEFAULT_LOCALE;
  const notable = notableSpecialties(specialties);
  const named = (entities: readonly Entity[], count: number) =>
    listed(entities.slice(0, count).map((each) => localize(each.name, locale)), locale);
  return [
    met
      ? t.markup("isletEncounter", { ...plainMarkup, name, neighbor: () => met })
      : placed
        ? t("isletPlaced", { name, noun: t(`isletNoun.${entity.type}`), zone })
        : t.markup(`islet.${entity.type}`, { ...plainMarkup, name }),
    zone && !placed ? t("isletZone", { zone }) : "",
    notable.length > 0 ? t("isletSpecialties", { items: named(notable, NAMED) }) : "",
    creatures.length > NAMED_CREATURES
      ? t("isletCreatures", { count: creatures.length, names: named(creatures, NAMED_CREATURES) })
      : "",
    OPENS_LATER.test(opens) ? t("isletOpens", { opens: opens.charAt(0).toLowerCase() + opens.slice(1) }) : "",
  ];
}

export async function planetoidSentences(entity: Planetoid, name: string, locale: Locale): Promise<string[]> {
  const [t, all, backlinks] = await Promise.all([
    getTranslations("detail.lead"),
    getTranslations(),
    getBacklinks(refOf(entity)),
  ]);
  const linked = (relation: string) => backlinks.find((group) => group.relation === relation)?.entities ?? [];
  const terrain = factText(entity, "Terrain", locale);
  const fruit = factText(entity, "Signature fruit", locale);
  const creatures = linked("spawnsHere");
  const living = [
    ...CREATURE_GROUPS.map(
      (group) => [group, creatures.filter((each) => each.kind === "critter" && each.category === group).length] as const,
    ),
    ["forage", linked("foundHere").length] as const,
  ]
    .filter(([, count]) => count > 0)
    .map(([group, count]) => t(`living.${group}`, { count }));
  return [
    terrain && fruit
      ? t.markup("planetoidTerrain", { ...plainMarkup, name, terrain, fruit })
      : entity.biome === "unknown"
        ? t.markup("planetoidPlain", { ...plainMarkup, name })
        : t.markup("planetoid", { ...plainMarkup, name, biome: all(`biome.${entity.biome}`).toLowerCase() }),
    living.length > 0 ? t("planetoidLiving", { groups: listed(living, locale) }) : "",
    factRow(entity, "Starting planet") ? t("planetoidStart") : "",
  ];
}

export async function woodSentence(where: Where, name: string, locale: Locale): Promise<string> {
  const t = await getTranslations();
  const trees = where.droppedBy.filter((source) => source.method === "chop").map((source) => localize(source.name, locale));
  if (trees.length === 1) {
    return t.markup("where.chop", { ...plainMarkup, name, article: articleFor(trees[0]), tree: () => trees[0] });
  }
  if (trees.length > NAMED) {
    return t("detail.lead.forageManyTrees", {
      name,
      count: trees.length,
      trees: listed(trees.slice(0, NAMED), locale),
    });
  }
  const chopped = locale === DEFAULT_LOCALE ? trees.map((tree) => `${articleFor(tree)} ${tree}`) : trees;
  return t("detail.lead.forageTrees", { name, trees: listed(chopped, locale, "disjunction") });
}

async function placeSentence(where: Where, name: string, locale: Locale): Promise<string> {
  const t = await getTranslations();
  const places = where.places.map((place) => localize(place.name, locale));
  if (places.length > NAMED) {
    return t("detail.lead.forageManyIslets", {
      name,
      count: places.length,
      islets: listed(places.slice(0, NAMED), locale),
    });
  }
  return t.markup(whereRole(where) === "tree" ? "where.itemGrows" : "where.itemFound", {
    ...plainMarkup,
    name,
    islets: () => listed(places, locale),
  });
}

export async function gradeSentences(entity: Entity, name: string, locale: Locale): Promise<string[] | null> {
  const t = await getTranslations("detail.lead");
  const crop = factText(entity, "Crop", locale);
  const grade = factRow(entity, "Grade")?.value;
  if (!crop || !grade?.eng || grade.eng === REGULAR_GRADE) return null;
  const how = factRow(entity, "How to grow");
  const seeds = factText(entity, "Grown from", locale);
  return [
    t("forageGrade", { name, grade: localize(grade, locale), crop }),
    how ? `${localize(how.label, locale)}: ${localize(how.value, locale)}` : "",
    seeds ? t("forageSeeds", { seeds }) : "",
  ];
}

async function ungatheredSentences(entity: Forage, name: string, locale: Locale): Promise<string[]> {
  const t = await getTranslations("detail.lead");
  const spoken = await voices(locale);
  const write = (lines: readonly LeadLine[]) => lines.map((line) => writeLine(line, spoken, locale)).filter(Boolean);
  const crop = factText(entity, "Crop", locale);
  const fruit = crop ? [] : write(await fruitLines(entity));
  if (fruit.length > 0) return fruit;
  const tree = factText(entity, "Grows on", locale);
  if (tree) return [t.markup("forageTree", { ...plainMarkup, name, several: "no", tree: () => tree })];
  const seeds = factText(entity, "Grown from", locale);
  if (crop) {
    const graded = await gradeSentences(entity, name, locale);
    if (graded) return graded;
    const how = factRow(entity, "How to grow");
    return [
      seeds ? t("forageCrop", { name, seeds }) : t.markup("foragePlain", { ...plainMarkup, name }),
      how ? `${localize(how.label, locale)}: ${localize(how.value, locale)}` : "",
    ];
  }
  const said = write(await plainForageLines(entity));
  return said.length > 0 ? said : [t.markup("foragePlain", { ...plainMarkup, name })];
}

export async function oreDescription(entity: Forage, locale: Locale): Promise<string[] | null> {
  const where = await getWhere(refOf(entity));
  const lead = whereRole(where) === "ore" ? oreLead(where) : null;
  if (!where || !lead) return null;
  const { say, owns } = await voices(locale);
  if (!ORE_SENTENCES.every(owns)) return null;
  const voice = say(...ORE_SENTENCES);
  const more = where.places.length - NAMED_ISLETS;
  const islets = [
    ...where.places.slice(0, NAMED_ISLETS).map((place) => localize(place.name, locale)),
    ...(more > 0 ? [voice.t("where.moreIslets", { count: more })] : []),
  ];
  return [
    ...oreSentences(lead, entity.name, voice).map(({ key, values }) => voice.t.markup(key, { ...plainMarkup, ...values })),
    ...(islets.length > 0 ? [voice.t.markup("where.lookOn", { islets: () => voice.list(islets) })] : []),
  ];
}

export async function forageSentences(entity: Forage, name: string, locale: Locale): Promise<string[]> {
  const [t, where, locations] = await Promise.all([
    getTranslations("detail.lead"),
    getWhere(refOf(entity)),
    resolveRefs(entity.locations),
  ]);
  const role = whereRole(where);
  const planets = [...new Set(locations.map((place) => localize(place.name, locale)))];
  const lead =
    where && role === "wood"
      ? [await woodSentence(where, name, locale)]
      : where && role && where.places.length > 0
        ? [await placeSentence(where, name, locale)]
        : planets.length > 0
          ? [t.markup("forage", { ...plainMarkup, name, places: () => listed(planets, locale) })]
          : await ungatheredSentences(entity, name, locale);
  const drops = (role === "tree" ? (where?.drops ?? []) : [])
    .filter((drop) => drop.ref?.kind === "forage")
    .slice(0, NAMED)
    .map((drop) => localize(drop.name, locale));
  const bears = factText(entity, "Bears", locale);
  return [
    ...lead,
    drops.length > 0 ? t("forageDrops", { items: listed(drops, locale) }) : "",
    bears ? t("forageBears", { fruit: bears }) : "",
  ];
}

export async function dishesSentence(entity: Forage, locale: Locale): Promise<string> {
  const count = entity.cooksInto?.length ?? 0;
  if (count === 0 || localize(entity.description, locale)) return "";
  return (await getTranslations("detail.lead"))("forageDishes", { count });
}

export async function feastSentences(entity: Recipe, name: string, locale: Locale): Promise<string[]> {
  const [t, format, table] = await Promise.all([
    getTranslations(),
    getSiteFormatter(),
    getDataTable(COOKING_TABLE),
  ]);
  const feast = feastFacts(table, entity.id, locale);
  if (!feast) return [];
  const { type, strength, price } = feast;
  return [
    t("detail.lead.feast", { name, type }),
    strength !== null && price !== null
      ? t("detail.lead.feastWorth", {
          strength: format.number(strength),
          price: format.number(price),
          currency: t("profit.dough"),
        })
      : "",
    t("detail.lead.feastHow"),
  ].filter(Boolean);
}
