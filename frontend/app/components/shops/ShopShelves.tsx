import { getLocale, getTranslations } from "next-intl/server";
import { PageMessages } from "@/app/components/shell/PageMessages";
import { ShopStockBrowser, type StockItem, type StockShelf } from "./ShopStockBrowser";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { entitiesById } from "@/lib/data-blocks";
import type { DataCell, DataSection } from "@/lib/data-tables";
import { shownTable } from "@/lib/data-view";
import { localize } from "@/lib/localize";
import { countedIn } from "@/lib/shop-listing";
import { shelfTitle, stockSummary, type PriceRange } from "@/lib/shop-stock";

type Translate = (key: "singlePrice" | "priceRange", values: Record<string, string | number>) => string;

function rangeText(range: PriceRange, number: Intl.NumberFormat, t: Translate): string {
  return range.min === range.max
    ? t("singlePrice", { price: number.format(range.min), currency: range.currency })
    : t("priceRange", { min: number.format(range.min), max: number.format(range.max), currency: range.currency });
}

export function priceRangeLine(ranges: readonly PriceRange[], number: Intl.NumberFormat, t: Translate): string {
  return ranges.map((range) => rangeText(range, number, t)).join(", ");
}

function isTemporary(cell: DataCell | undefined): boolean {
  return typeof cell === "object" && cell !== null && !Array.isArray(cell) && cell.eng === "Temporary offer";
}

export async function ShopShelves({ shelves }: { shelves: readonly DataSection[] }) {
  const locale = (await getLocale()) as Locale;
  const [t, lookup] = await Promise.all([
    getTranslations("shopStock"),
    entitiesById(shelves.flatMap((shelf) => shelf.rows)),
  ]);
  const lang = HTML_LANG[locale];
  const number = new Intl.NumberFormat(lang);
  const overall = stockSummary(shelves, locale);
  const items: StockItem[] = [];
  const shelfIndex: StockShelf[] = [];
  for (const shelf of shelves) {
    const shown = shownTable(shelf.columns, shelf.rows, locale, lookup);
    const at = (key: string) => shown.columns.findIndex((column) => column.key === key);
    const summary = stockSummary([shelf], locale);
    shelfIndex.push({
      id: shelf.id,
      title: shelfTitle(localize(shelf.title, locale), locale),
      count: shelf.rows.length,
      range: priceRangeLine(summary.ranges, number, t),
    });
    shown.rows.forEach((row, index) => {
      const item = row[at("item")];
      const first = Array.isArray(item) ? item[0] : undefined;
      const price = row[at("price")];
      const currency = row[at("currency")];
      const level = row[at("level")];
      items.push({
        key: `${shelf.id}-${index}`,
        shelf: shelf.id,
        name: first?.name ?? "",
        ...(first?.href ? { href: first.href } : {}),
        ...(first?.icon ? { icon: first.icon } : {}),
        price: typeof price === "number" ? price : null,
        currency: typeof currency === "string" ? countedIn({ [locale]: currency }, locale) : "",
        level: typeof level === "number" ? level : null,
        temporary: isTemporary(shelf.rows[index].restocks),
      });
    });
  }
  const currencies = [...new Set(items.map((item) => item.currency).filter(Boolean))];
  return (
    <div className="flex flex-col gap-6">
      <p className="max-w-measure text-small sm:text-base">
        {t("overview", { count: overall.count, shelves: shelves.length })}
        {overall.ranges.length > 0 && ` ${t("overviewPrices", { range: priceRangeLine(overall.ranges, number, t) })}`}
      </p>
      <PageMessages names={["shopStock"]}>
        <ShopStockBrowser items={items} shelves={shelfIndex} currencies={currencies} />
      </PageMessages>
    </div>
  );
}
