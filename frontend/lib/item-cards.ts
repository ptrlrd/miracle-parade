import type { Locale } from "@/i18n/locales";
import type { DataTable } from "@/lib/data-tables";
import { localize } from "@/lib/localize";
import { listingsFromTable, sellsForNeighbors, type ShopListing } from "@/lib/shop-listing";
import { firstSource, shortSource, type ShortSource } from "@/lib/source-names";
import type { Entity, Item } from "@/types/game-data";

const BOX_SECTION = "box-contents";
const GROWN_FROM_ROW = "Grown from";
const GRADE_ROW = "Grade";
const REGULAR = "Regular";
const SOURCE_ROWS = ["Obtained from", "How to get"];

export interface CardPrice {
  shop: string;
  amount: number;
  currency: string;
}

export type ItemFact =
  | { type: "box"; count: number; price: CardPrice | null }
  | { type: "seed"; crop: string; price: CardPrice | null }
  | { type: "shop"; price: CardPrice }
  | { type: "source"; label: string; short: ShortSource | null };

const plain = (name: string | undefined) => (name ?? "").trim().toLowerCase();

function rowOf(entity: Entity, label: string) {
  return entity.extra?.find((row) => row.label.eng === label)?.value;
}

export function withItemRefs(table: DataTable | null, items: readonly Pick<Entity, "id" | "name">[]): DataTable | null {
  if (!table) return null;
  const byName = new Map(items.map((item) => [plain(item.name.eng), item.id]));
  return {
    ...table,
    sections: table.sections.map((section) => ({
      ...section,
      rows: section.rows.map((row) =>
        Array.isArray(row.item) && row.item.some((item) => !item.ref)
          ? {
              ...row,
              item: row.item.map((item) => {
                const ref = item.ref ?? byName.get(plain(item.name.eng));
                return ref ? { ...item, ref } : item;
              }),
            }
          : row,
      ),
    })),
  };
}

export function grownFrom(seed: Pick<Entity, "name">, plants: readonly Entity[]): Entity[] {
  const name = plain(seed.name.eng);
  return name ? plants.filter((plant) => plain(rowOf(plant, GROWN_FROM_ROW)?.eng) === name) : [];
}

export function regularPlant(plants: readonly Entity[]): Entity | undefined {
  return plants.find((plant) => (rowOf(plant, GRADE_ROW)?.eng ?? REGULAR) === REGULAR) ?? plants[0];
}

function cardPrice(listings: readonly ShopListing[] | undefined): CardPrice | null {
  const own = (listings ?? []).filter((listing) => listing.price > 0 && !sellsForNeighbors(listing.sectionId));
  const listing = own.find((each) => !each.temporary) ?? own[0];
  return listing ? { shop: listing.shop, amount: listing.price, currency: listing.currency } : null;
}

function withoutFree(table: DataTable | null): DataTable | null {
  return (
    table && {
      ...table,
      sections: table.sections.map((section) => ({ ...section, rows: section.rows.filter((row) => row.price !== 0) })),
    }
  );
}

export function itemFacts(
  items: readonly Item[],
  plants: readonly Entity[],
  shops: DataTable | null,
  locale: Locale,
  growsLocale: Locale = locale,
): Map<string, ItemFact> {
  const listings = listingsFromTable(withoutFree(withItemRefs(shops, items)), locale);
  const held = new Map<string, number>();
  for (const row of shops?.sections.find((section) => section.id === BOX_SECTION)?.rows ?? []) {
    for (const box of Array.isArray(row.box) ? row.box : []) {
      if (box.ref) held.set(box.ref, (held.get(box.ref) ?? 0) + 1);
    }
  }
  const facts = new Map<string, ItemFact>();
  for (const item of items) {
    const price = cardPrice(listings.get(item.id));
    const count = held.get(item.id);
    const plant = regularPlant(grownFrom(item, plants));
    if (count) facts.set(item.id, { type: "box", count, price });
    else if (plant) facts.set(item.id, { type: "seed", crop: localize(plant.name, growsLocale), price });
    else if (price) facts.set(item.id, { type: "shop", price });
    else {
      const source = SOURCE_ROWS.map((label) => rowOf(item, label)).find(Boolean);
      const label = firstSource(localize(source, locale));
      if (label) facts.set(item.id, { type: "source", label, short: shortSource(firstSource(source?.eng ?? "")) });
    }
  }
  return facts;
}
