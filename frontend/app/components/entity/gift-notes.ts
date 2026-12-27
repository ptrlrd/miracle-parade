import type { Voices } from "@/i18n/voices";
import { resolveRef, resolveRefs } from "@/lib/api";
import { getDataTable } from "@/lib/data-tables";
import { giftWay } from "@/lib/gift-ways";
import { localize } from "@/lib/localize";
import { materialSource } from "@/lib/material-sources";
import { listingsFromTable, SHOP_TABLE, type ShopListing } from "@/lib/shop-listing";
import { getWhere } from "@/lib/where";
import type { Entity, Shop } from "@/types/game-data";

const TREE_ROW = "Grows on";
const NOTE_KEYS = [
  "detail.giftWay.shop",
  "detail.giftWay.cook",
  "detail.giftWay.craft",
  "detail.giftWay.found",
  "detail.giftWay.foundMore",
];

type Voice = ReturnType<Voices["say"]>;

async function foundLine(gift: Entity, voice: Voice): Promise<string> {
  const where = await getWhere({ kind: gift.kind, id: gift.id }).catch(() => null);
  const source = materialSource(gift, where, voice.locale);
  if (!source) {
    const tree = localize(gift.extra?.find((row) => row.label.eng === TREE_ROW)?.value, voice.locale);
    return tree ? voice.t("detail.giftWay.found", { places: tree }) : "";
  }
  if (source.type === "text") return source.text;
  const names =
    source.type === "named"
      ? source.named.map((each) => localize(each.name, voice.locale))
      : (await resolveRefs(source.refs).catch(() => [])).map((place) => localize(place.name, voice.locale));
  if (names.length === 0) return "";
  const places = names.join(", ");
  return source.more > 0
    ? voice.t("detail.giftWay.foundMore", { places, count: source.more })
    : voice.t("detail.giftWay.found", { places });
}

async function giftNote(gift: Entity, listings: readonly ShopListing[], shops: readonly Shop[], voice: Voice): Promise<string> {
  const recipe = gift.kind === "furniture" && gift.recipe ? await resolveRef(gift.recipe).catch(() => null) : null;
  const way = giftWay(gift, listings, recipe?.kind === "recipe" ? recipe : null);
  if (way?.type === "shop") {
    const { listing } = way;
    const page = shops.find((shop) => shop.stock && listing.sectionId.startsWith(shop.stock.prefix));
    return voice.t("detail.giftWay.shop", {
      shop: page ? localize(page.name, voice.locale) : listing.shop,
      price: voice.format.number(listing.price),
      currency: listing.currency,
    });
  }
  if (way?.type === "cook") return voice.t("detail.giftWay.cook", { ingredients: localize(way.ingredients, voice.locale) });
  if (way?.type === "craft") {
    const pages = new Map((await resolveRefs(way.materials.map((each) => each.item)).catch(() => [])).map((page) => [page.id, page]));
    const materials = way.materials.flatMap(({ item, qty }) => {
      const page = pages.get(item.id);
      return page ? [`${localize(page.name, voice.locale)} ×${voice.format.number(qty)}`] : [];
    });
    if (materials.length === way.materials.length) return voice.t("detail.giftWay.craft", { materials: materials.join(", ") });
  }
  return foundLine(gift, voice);
}

export async function giftNotes(
  gifts: readonly Entity[],
  shops: readonly Shop[],
  say: Voices["say"],
): Promise<ReadonlyMap<string, string>> {
  if (gifts.length === 0) return new Map();
  const voice = say(...NOTE_KEYS);
  const listings = listingsFromTable(await getDataTable(SHOP_TABLE).catch(() => null), voice.locale);
  const notes = await Promise.all(
    gifts.map(async (gift) => [gift.id, await giftNote(gift, listings.get(gift.id) ?? [], shops, voice).catch(() => "")] as const),
  );
  return new Map(notes.filter(([, note]) => note !== ""));
}
