import { getLocale, getTranslations } from "next-intl/server";
import { CutoffList } from "@/app/components/entity/CutoffList";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { entitiesById, namedEntities } from "@/lib/data-blocks";
import type { DataItem, DataSection } from "@/lib/data-tables";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { shelfTitle, stockSummary } from "@/lib/shop-stock";
import type { Shop } from "@/types/game-data";
import { priceRangeLine } from "./ShopShelves";

const SHELF_CUTOFF = 8;
const EXAMPLES = 3;

const firstItems = (shelf: DataSection): DataItem[] =>
  shelf.rows.flatMap((row) => (Array.isArray(row.item) ? row.item.slice(0, 1) : []));

export async function ShelfRows({ shop, shelves }: { shop: Shop; shelves: readonly DataSection[] }) {
  const locale = (await getLocale()) as Locale;
  const [stock, list, lookup, named] = await Promise.all([
    getTranslations("shopStock"),
    getTranslations("cookList"),
    entitiesById(shelves.flatMap((shelf) => shelf.rows.slice(0, EXAMPLES))),
    namedEntities(["item"]),
  ]);
  const number = new Intl.NumberFormat(HTML_LANG[locale]);
  return (
    <CutoffList
      cutoff={SHELF_CUTOFF}
      showAll={list("showAll", { count: shelves.length })}
      className="grid lg:grid-cols-2 lg:gap-x-8"
      itemClassName="min-w-0 border-b border-line py-2"
      items={shelves.map((shelf) => {
        const summary = stockSummary([shelf], locale);
        return {
          key: shelf.id,
          node: (
            <>
              <Link href={`${entityHref(shop)}#${shelf.id}`} className="link inline-flex min-h-11 items-center font-bold sm:min-h-8">
                {shelfTitle(localize(shelf.title, locale), locale)}
              </Link>
              <p className="text-micro text-muted tabular-nums">
                {[stock("itemCount", { count: summary.count }), priceRangeLine(summary.ranges, number, stock)]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <ul className="flex flex-wrap items-center gap-x-4 text-small">
                {firstItems(shelf)
                  .slice(0, EXAMPLES)
                  .map((item, at) => {
                    const page = item.ref ? lookup(item.ref) : named(item.name.eng ?? "");
                    return (
                      <li key={at} className="inline-flex min-h-11 items-center sm:min-h-8">
                        {page ? (
                          <Link href={entityHref(page)} className="link tap">
                            {localize(page.name, locale)}
                          </Link>
                        ) : (
                          localize(item.name, locale)
                        )}
                      </li>
                    );
                  })}
              </ul>
            </>
          ),
        };
      })}
    />
  );
}
