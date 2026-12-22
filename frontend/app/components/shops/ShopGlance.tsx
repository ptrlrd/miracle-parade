import { getLocale, getTranslations } from "next-intl/server";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { getDataTable } from "@/lib/data-tables";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { shopShelves, stockSummary } from "@/lib/shop-stock";
import type { Shop } from "@/types/game-data";
import { priceRangeLine } from "./ShopShelves";

export async function ShopGlance({ shop, keeperName }: { shop: Shop; keeperName: string }) {
  const locale = (await getLocale()) as Locale;
  const [t, table] = await Promise.all([
    getTranslations("shopStock"),
    shop.stock ? getDataTable(shop.stock.table) : null,
  ]);
  const shelves = shopShelves(table, shop.stock);
  if (shelves.length === 0) return null;
  const summary = stockSummary(shelves, locale);
  const number = new Intl.NumberFormat(HTML_LANG[locale]);
  return (
    <div className="flex flex-col gap-2">
      <p className="max-w-measure">
        {t("keeperSummary", {
          name: keeperName,
          count: summary.count,
          range: priceRangeLine(summary.ranges, number, t),
        })}
      </p>
      <p>
        <Link href={entityHref(shop)} className="link font-extrabold">
          {t("seeShop", { name: localize(shop.name, locale) })}
        </Link>
      </p>
    </div>
  );
}
