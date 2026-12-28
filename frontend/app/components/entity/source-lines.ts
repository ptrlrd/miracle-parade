import { DEFAULT_LOCALE, type Locale } from "@/i18n/locales";
import { getBacklinks, listEntities, refOf, resolveRef, resolveRefs } from "@/lib/api";
import { seedListings } from "@/lib/crop-seeds";
import { getDataTable, type DataMention, type DataTable } from "@/lib/data-tables";
import { entityHref } from "@/lib/entity-links";
import { exactSource, type ExactSource, type KeepsakeSource } from "@/lib/exact-source";
import { KEEPSAKE_ANCHOR } from "@/lib/keepsake-links";
import { severalOf, type LeadLine, type LineKey, type LineLink, type SaidLine } from "@/lib/lead-line";
import { counted, isPlural, pluralOf } from "@/lib/plural";
import { seedUnlockLevel } from "@/lib/seed-facts";
import { listingsFromTable, sellsForNeighbors, SHOP_TABLE } from "@/lib/shop-listing";
import { DETAILS_ROW, rowOf } from "@/lib/source-details";
import { firstSource, sourceHref } from "@/lib/source-names";
import { getWhere } from "@/lib/where";
import type { Entity, EntityKind, Forage, Localized, Shop } from "@/types/game-data";

const SERVICES_TABLE = "neighbor-services";
const RACKS_SECTION = "trading-racks";
const KEEPSAKES_TABLE = "neighbor-keepsakes";
const ARCHIBOOS_SECTION = "archiboos";
const FARMING_TABLE = "farming";
const GRADES_SECTION = "grades";
const MATERIALS_SECTION = "composter-materials";
const DROPS_TABLE = "drops";
const SHAKING_SECTION = "tree-shaking";
const OBTAINED_ROW = "Obtained from";
const TYPE_ROW = "Type";
const GRADE_ROW = "Grade";
const CROP_ROW = "Crop";
const SEEDS_ROW = "Grown from";
const TREE_ROW = "Grows on";
const BEARS_ROW = "Bears";
const GROWS_INTO_ROW = "Grows into";
const REGULAR = "Regular";
const WARDROBE = "Neighbor Wardrobe";
const GALLERY_TYPES: ReadonlySet<string> = new Set(["Flower", "Fruit", "Mushroom", "Seed", "Shrub", "Tree"]);
const COOKED_TYPES: ReadonlySet<string> = new Set(["Flower", "Fruit", "Mushroom"]);
const COMPOSTED_TYPES: ReadonlySet<string> = new Set(["Shrub", "Tree"]);
const CHEST = /^(.+) Starsea Voyage Surprise Chest$/;
const PLACED_SOURCES: Readonly<Record<string, LineKey>> = {
  Gathering: "detail.lead.fromGround",
  "Beach Foraging": "detail.lead.fromBeach",
  "Dig up with shovel": "detail.lead.digUp",
};
const FARMING_LEVELS = 12;
const PLACES_NAMED = 3;
const INGREDIENTS: readonly EntityKind[] = ["crop", "forage", "item"];

const said = (line: SaidLine): SaidLine => line;
const plain = (text: string | undefined): string => (text ?? "").trim().toLowerCase();
const linkTo = (entity: Entity, hash = ""): LineLink => ({ text: entity.name, href: `${entityHref(entity)}${hash}` });
const inBoth = (eng: string, shown: string, locale: Locale): Localized => ({ [locale]: shown, eng: counted(eng) });

function severalNamed(name: Localized): { name: Localized; several: "yes" | "no" } {
  const eng = pluralOf(name.eng ?? "");
  return name.eng && eng !== name.eng ? { name: { ...name, eng }, several: "yes" } : { name, several: "no" };
}

async function byName(kinds: readonly EntityKind[], english: string | undefined): Promise<Entity | null> {
  const wanted = plain(english);
  if (!wanted) return null;
  for (const kind of kinds) {
    const found = (await listEntities(kind).catch(() => [])).find((each) => plain(each.name.eng) === wanted);
    if (found) return found;
  }
  return null;
}

async function currencyLink(name: Localized): Promise<LineLink> {
  const page = await byName(["currency"], name.eng);
  return page ? { ...linkTo(page), text: severalOf(page.name) } : { text: severalOf(name) };
}

async function archibooLink(source: KeepsakeSource): Promise<LineLink> {
  const table = await getDataTable(KEEPSAKES_TABLE).catch(() => null);
  const rows = table?.sections.find((section) => section.id === ARCHIBOOS_SECTION)?.rows ?? [];
  const row = rows.find((each) => Array.isArray(each.neighbor) && each.neighbor.some((item) => item.ref === source.neighbor));
  const ref = Array.isArray(row?.archiboo) ? row.archiboo[0]?.ref : undefined;
  const page = ref ? await resolveRef({ kind: "currency", id: ref }) : null;
  return page ? { ...linkTo(page), text: severalOf(page.name) } : { text: source.currency };
}

async function keepsakeLines(source: KeepsakeSource): Promise<SourceLead | null> {
  const giver = await resolveRef({ kind: "neighbor", id: source.neighbor });
  if (!giver) return null;
  const archiboos = await archibooLink(source);
  const neighbor = linkTo(giver, `#${KEEPSAKE_ANCHOR}`);
  const stage = source.stage;
  const price = { paid: source.cost === null ? "no" : "yes", cost: source.cost ?? 0 };
  const links = { neighbor, archiboos };
  const from: SaidLine = source.season
    ? { key: "detail.exact.keepsakeSeason", values: { ...price, stage, season: source.season }, links }
    : { key: "detail.exact.keepsake", values: { ...price, stage }, links };
  return {
    lines: [
      from,
      ...(source.pass ? [said({ key: "detail.exact.needsPass" })] : []),
      ...(source.repeat === null
        ? []
        : source.cost === null
          ? [said({ key: "detail.exact.extraCopyOf", values: { cost: source.repeat }, links: { archiboos } })]
          : [said({ key: "detail.exact.extraCopy", values: { cost: source.repeat } })]),
    ],
    short: { key: "detail.exact.keepsakeShort", values: { stage }, links: { neighbor } },
  };
}

export interface SourceLead {
  lines: LeadLine[];
  short: SaidLine;
  rackSales?: number;
}

function rackShort(sales: number): SaidLine {
  return sales === 0 ? { key: "detail.exact.firstRackShort" } : { key: "detail.exact.rackShort", values: { sales } };
}

export async function rackLines(): Promise<Map<string, SaidLine>> {
  const table = await getDataTable(SERVICES_TABLE).catch(() => null);
  const rows = table?.sections.find((section) => section.id === RACKS_SECTION)?.rows ?? [];
  return new Map(
    rows.flatMap(({ rack, sales }) =>
      typeof sales === "number" && Array.isArray(rack)
        ? rack.flatMap(({ ref }) => (ref ? [[ref, rackShort(sales)] as const] : []))
        : [],
    ),
  );
}

async function linesFor(source: ExactSource): Promise<SourceLead | null> {
  if (source.type === "keepsake") return keepsakeLines(source);
  if (source.type === "rack") {
    const { sales } = source;
    return {
      lines: [said(sales === 0 ? { key: "detail.exact.firstRack" } : { key: "detail.exact.rack", values: { sales } })],
      short: rackShort(sales),
      rackSales: sales,
    };
  }
  const currency = await currencyLink(source.currency);
  const key =
    source.stand === "daily" ? "giftariumDaily" : source.stand === "fixed" ? "giftariumFixed" : "giftarium";
  const values = { price: source.price };
  return {
    lines: [said({ key: `detail.exact.${key}`, values, links: { currency } })],
    short: { key: "detail.exact.giftariumShort", values, links: { currency } },
  };
}

export async function exactLead(entity: Entity, mentions: readonly DataMention[]): Promise<SourceLead | null> {
  const source = exactSource(mentions, entity.id);
  return source ? linesFor(source) : null;
}

export function writtenDetails(entity: Pick<Entity, "extra">): LeadLine[] {
  const row = rowOf(entity, DETAILS_ROW);
  return row ? [{ text: row.value }] : [];
}

export async function treeOf(entity: Entity): Promise<Entity | null> {
  const named = rowOf(entity, TREE_ROW)?.value.eng;
  if (named) return byName(["forage", "crop"], named);
  if (entity.kind !== "forage") return null;
  const wanted = plain(entity.name.eng);
  const trees = await listEntities("forage").catch(() => []);
  return trees.find((each) => plain(rowOf(each, BEARS_ROW)?.value.eng) === wanted) ?? null;
}

function shakingChance(drops: DataTable | null, tree: Entity, fruit: Entity): Localized | null {
  const rows = drops?.sections.find((section) => section.id === SHAKING_SECTION)?.rows ?? [];
  const names = (cell: unknown, page: Entity) =>
    Array.isArray(cell) && cell.some((item) => item.ref === page.id || (!item.ref && plain(item.name?.eng) === plain(page.name.eng)));
  const chance = rows.find((row) => names(row.tree, tree) && names(row.item, fruit))?.chance;
  return typeof chance === "object" && chance !== null && !Array.isArray(chance) ? chance : null;
}

async function placesOf(entity: Entity): Promise<LineLink[]> {
  const where = await getWhere(refOf(entity)).catch(() => null);
  const refs = [...(where?.places ?? []), ...(where?.planets ?? [])];
  if (refs.length > 0) {
    const pages = await resolveRefs(refs.flatMap(({ ref }) => (ref ? [{ kind: ref.kind, id: ref.id }] : [])));
    return refs.slice(0, PLACES_NAMED).map(({ ref, name }) => {
      const page = pages.find((each) => each.id === ref?.id);
      return page ? linkTo(page) : { text: name };
    });
  }
  const backlinks = await getBacklinks(refOf(entity)).catch(() => []);
  const islets = backlinks.find((group) => group.relation === "onIslets")?.entities ?? [];
  if (islets.length > 0) return islets.slice(0, PLACES_NAMED).map((islet) => linkTo(islet));
  const locations = "locations" in entity ? await resolveRefs(entity.locations) : [];
  return locations.slice(0, PLACES_NAMED).map((place) => linkTo(place));
}

export async function fruitLines(entity: Entity): Promise<LeadLine[]> {
  const tree = await treeOf(entity);
  if (!tree) return [];
  const [drops, places] = await Promise.all([getDataTable(DROPS_TABLE).catch(() => null), placesOf(tree)]);
  const chance = shakingChance(drops, tree, entity);
  const fruit = severalNamed(entity.name);
  return [
    {
      key: "detail.lead.forageTree",
      ...(fruit.several === "yes" ? { english: "detail.lead.fruitTrees" } : {}),
      values: { name: fruit.name },
      links: { tree: { ...linkTo(tree), text: severalNamed(tree.name).name } },
    },
    ...(chance ? [said({ key: "detail.lead.shakeIt", values: { chance } })] : []),
    ...(places.length > 0
      ? [said({ key: "detail.lead.growsOn", values: severalNamed(tree.name), links: { places } })]
      : []),
  ];
}

export function isWardrobePiece(entity: Entity): boolean {
  return entity.kind === "forage" && rowOf(entity, OBTAINED_ROW)?.value.eng === WARDROBE;
}

async function wardrobeLines(entity: Entity): Promise<LeadLine[]> {
  const player = await byName(["clothing"], entity.name.eng);
  const sold = player?.kind === "clothing" ? player.sources?.value?.find((line) => line.price && line.currency) : undefined;
  return [
    { key: "detail.lead.neighborClothing", values: { name: entity.name, several: isPlural(entity.name.eng ?? "") ? "yes" : "no" } },
    ...(player
      ? [
          said(sold
            ? {
                key: "detail.lead.playerVersionSold",
                values: { shop: sold.label, price: sold.price!, currency: severalOf(sold.currency!) },
                links: { player: { ...linkTo(player), text: {} } },
              }
            : { key: "detail.lead.playerVersion", links: { player: { ...linkTo(player), text: {} } } }),
        ]
      : []),
  ];
}

export function placedLines(entity: Entity): LeadLine[] {
  const label = firstSource(rowOf(entity, OBTAINED_ROW)?.value.eng ?? "");
  const key = PLACED_SOURCES[label];
  if (key) return [said({ key })];
  const voyage = CHEST.exec(label)?.[1];
  if (!voyage) return [];
  const href = sourceHref(label);
  const voyages = { text: { eng: `${voyage} voyages` }, ...(href ? { href } : {}) };
  return [said({ key: "detail.lead.fromChest", links: { voyages } })];
}

function isIngredient(entity: Forage): boolean {
  return (entity.cooksInto?.length ?? 0) > 0;
}

async function isMaterial(entity: Entity): Promise<boolean> {
  const backlinks = await getBacklinks(refOf(entity)).catch(() => []);
  return backlinks.some((group) => group.relation === "usedIn" && group.entities.length > 0);
}

export async function plainForageLines(entity: Forage): Promise<LeadLine[]> {
  if (isWardrobePiece(entity)) return wardrobeLines(entity);
  const values = { name: entity.name };
  const plant = rowOf(entity, GROWS_INTO_ROW)?.value;
  const type = rowOf(entity, TYPE_ROW)?.value.eng ?? "";
  const opener: SaidLine = plant
    ? { key: "detail.lead.forageSeed", values: { ...values, plant } }
    : GALLERY_TYPES.has(type)
      ? {
          key: COOKED_TYPES.has(type) ? "detail.lead.ingredientType" : "detail.lead.forageType",
          values: { ...values, type: type.toLowerCase() },
        }
      : isIngredient(entity)
        ? { key: "detail.lead.ingredient", values }
        : (await isMaterial(entity))
          ? { key: "detail.lead.material", values }
          : { key: "detail.lead.foragePlain", values };
  return [opener];
}

export async function composterLines(entity: Entity): Promise<LeadLine[]> {
  const type = rowOf(entity, TYPE_ROW)?.value.eng ?? "";
  if (!COMPOSTED_TYPES.has(type)) return [];
  const farming = await getDataTable(FARMING_TABLE).catch(() => null);
  const rows = farming?.sections.find((section) => section.id === MATERIALS_SECTION)?.rows ?? [];
  const row = rows.find((each) => {
    const material = each.material;
    return (
      typeof material === "object" &&
      material !== null &&
      !Array.isArray(material) &&
      (material.eng ?? "").split(", ").includes(`${type}s`)
    );
  });
  const favors = Array.isArray(row?.favors) ? row.favors : [];
  if (favors.length !== 1) return [];
  const page = favors[0].ref ? await resolveRef({ kind: "item", id: favors[0].ref }) : await byName(["item"], favors[0].name.eng);
  return [{ key: "detail.lead.composter", links: { fertilizer: page ? linkTo(page) : { text: favors[0].name } } }];
}

export async function gradeLines(entity: Entity): Promise<LeadLine[]> {
  const grade = rowOf(entity, GRADE_ROW)?.value;
  const crop = rowOf(entity, CROP_ROW)?.value;
  if (!grade?.eng || !crop || grade.eng === REGULAR) return [];
  const farming = await getDataTable(FARMING_TABLE).catch(() => null);
  const row = farming?.sections
    .find((section) => section.id === GRADES_SECTION)
    ?.rows.find((each) => typeof each.grade === "object" && !Array.isArray(each.grade) && each.grade?.eng === grade.eng);
  const how = typeof row?.how === "object" && !Array.isArray(row.how) ? row.how : null;
  const level = typeof row?.level === "number" ? row.level : null;
  const unlocks = "cookingGrade" in entity && entity.cookingGrade && level !== null && level < FARMING_LEVELS;
  return [
    { key: "detail.lead.forageGrade", values: { name: entity.name, grade, crop } },
    ...(how ? [{ text: how }] : []),
    ...(unlocks ? [said({ key: "detail.lead.gradeUnlock", values: { level: level + 1 } })] : []),
  ];
}

async function soldLine(entity: Entity, table: DataTable | null, shops: readonly Shop[], locale: Locale): Promise<LeadLine[]> {
  const listing = (listingsFromTable(table, locale).get(entity.id) ?? []).find(
    (each) => each.price > 0 && !each.temporary && !sellsForNeighbors(each.sectionId),
  );
  if (!listing) return [];
  const shop = shops.find((each) => each.stock && listing.sectionId.startsWith(each.stock.prefix));
  return [
    {
      key: "detail.soldAt",
      values: { price: listing.price, currency: inBoth(listing.currencyKey, listing.currency, locale), terms: "" },
      links: { shop: shop ? linkTo(shop) : { text: { [locale]: listing.shop } } },
    },
  ];
}

async function seedLines(entity: Entity, table: DataTable | null, shops: readonly Shop[], locale: Locale): Promise<LeadLine[]> {
  const named = rowOf(entity, SEEDS_ROW)?.value;
  if (!named?.eng) return [];
  const page = await byName(["item", "crop", "forage"], named.eng);
  const seed = page ? linkTo(page) : { text: named };
  const listings = seedListings(table, named.eng, locale);
  const offer = listings.find((each) => !each.rotating)?.offer;
  if (offer) {
    const shop = shops.find((each) => each.stock && offer.sectionId.startsWith(each.stock.prefix));
    const level = page ? seedUnlockLevel(page) : null;
    return [
      {
        key: "detail.ingredient.seeds",
        values: { price: offer.price, currency: inBoth(offer.currencyKey, offer.currency, locale) },
        links: { seed, shop: shop ? linkTo(shop) : { text: { [locale]: offer.shop } } },
      },
      ...(level === null ? [] : [said({ key: "detail.seedUnlock", values: { level } })]),
    ];
  }
  if (!table || listings.length > 0) return [];
  const places = await placesOf(entity);
  const label = page && rowOf(page, OBTAINED_ROW)?.value;
  return [
    { key: "detail.ingredient.noShop", links: { seed } },
    ...(places.length > 0
      ? [said({ key: "detail.lead.growsOn", values: { name: entity.name, several: "no" }, links: { places } })]
      : label
        ? [said({ key: "detail.ingredient.seedLabel", values: { source: label } })]
        : []),
  ];
}

export async function ingredientLines(english: string, locale: Locale = DEFAULT_LOCALE): Promise<LeadLine[]> {
  const entity = await byName(INGREDIENTS, english);
  if (!entity) return [];
  const [table, shops] = await Promise.all([
    getDataTable(SHOP_TABLE).catch(() => null),
    listEntities("shop").catch(() => [] as Shop[]),
  ]);
  const sold = await soldLine(entity, table, shops, locale);
  if (sold.length > 0) return sold;
  const seeds = await seedLines(entity, table, shops, locale);
  return seeds.length > 0 ? seeds : fruitLines(entity);
}

export async function ingredientSources(names: readonly string[], locale: Locale): Promise<Map<string, LeadLine[]>> {
  const wanted = [...new Set(names.filter(Boolean))];
  const found = await Promise.all(wanted.map(async (name) => [name, await ingredientLines(name, locale)] as const));
  return new Map(found.filter(([, lines]) => lines.length > 0));
}

export async function seedOriginLines(seed: Entity, plant: Entity | undefined): Promise<LeadLine[]> {
  if (!plant) return [];
  const places = await placesOf(plant);
  return places.length === 0
    ? []
    : [
        { key: "detail.ingredient.noShop", links: { seed: { text: seed.name } } },
        { key: "detail.lead.growsOn", values: { name: plant.name, several: "no" }, links: { places } },
      ];
}
