import type { ReactNode } from "react";
import type { Locale } from "@/i18n/locales";
import type { Voice } from "@/i18n/voices";
import { listEntities, resolveRefs } from "@/lib/api";
import { getDataTable } from "@/lib/data-tables";
import { furnitureSketches } from "@/lib/furniture-index";
import { requestAnchor, requestPieces, type FurnitureRequest } from "@/lib/furniture-request";
import { localize } from "@/lib/localize";
import { DOUGH, listingsFromTable, SHOP_TABLE } from "@/lib/shop-listing";
import { unbroken } from "@/lib/size-text";
import type { Shop } from "@/types/game-data";
import { DoughAmount } from "./DoughAmount";
import { RequestPieces } from "./RequestPieces";

const GLENN_SHOP = "glenns-goods";

export async function requestBlock(
  request: FurnitureRequest,
  shops: readonly Shop[],
  locale: Locale,
  say: (...keys: string[]) => Voice,
  words: { craft: string; tiles: string },
): Promise<ReactNode> {
  const [sketches, table, recipes] = await Promise.all([
    furnitureSketches(locale),
    getDataTable(SHOP_TABLE).catch(() => null),
    listEntities("recipe").catch(() => []),
  ]);
  const shelves = shops.find((shop) => shop.slug === GLENN_SHOP)?.stock?.prefix;
  const prices = new Map(
    [...listingsFromTable(table, locale)].flatMap(([id, listings]) => {
      const regular = listings.find(
        (listing) =>
          shelves !== undefined &&
          listing.sectionId.startsWith(shelves) &&
          !listing.temporary &&
          listing.price > 0 &&
          listing.currencyKey === DOUGH,
      );
      return regular ? [[id, regular.price] as const] : [];
    }),
  );
  const { buy, craft } = requestPieces(request, sketches.values(), prices, recipes);
  const priceOf = new Map(buy.map(({ id, price }) => [id, price]));
  const ids = [...priceOf.keys(), ...(craft ? [craft] : [])];
  const found = await resolveRefs(ids.map((id) => ({ kind: "furniture" as const, id }))).catch(() => []);
  const pieces = ids.flatMap((id) => found.find((piece) => piece.id === id) ?? []);
  if (pieces.length === 0) return null;
  return (
    <RequestPieces
      id={requestAnchor(request)}
      title={localize(request.request, locale)}
      request={request}
      pieces={pieces}
      facts={Object.fromEntries(
        pieces.map(({ id }) => {
          const size = sketches.get(id)?.size;
          const price = priceOf.get(id);
          return [
            id,
            [
              size ? unbroken(`${size} ${words.tiles}`) : null,
              price === undefined ? words.craft : <DoughAmount key="price" amount={price} />,
            ].filter(Boolean),
          ];
        }),
      )}
      line={say("bondQuests.requestLine")}
      all={say("bondQuests.requestAll")}
    />
  );
}
