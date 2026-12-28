import { StackedTable } from "@/app/components/data/StackedTable";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { linkNamed, loadTable, namedEntities, type LoadedSection } from "@/lib/data-blocks";
import type { DataCell } from "@/lib/data-tables";
import type { Currency } from "@/types/game-data";

const SECTION_COLUMNS: Readonly<Record<string, readonly string[]>> = {
  exchange: ["from", "to"],
  packs: ["pack"],
};

function namesIn(cell: DataCell): string[] {
  return Array.isArray(cell) ? cell.map((item) => (item.name.eng ?? "").trim().toLowerCase()) : [];
}

function onlyAbout(section: LoadedSection, name: string): LoadedSection {
  const columns = SECTION_COLUMNS[section.id] ?? [];
  const keep = section.source.rows.map((row) => columns.some((key) => namesIn(row[key]).includes(name)));
  return {
    ...section,
    source: { ...section.source, rows: section.source.rows.filter((_, at) => keep[at]) },
    rows: section.rows.filter((_, at) => keep[at]),
  };
}

const EXCHANGE = "exchange";

export interface ExchangeWords {
  get: string;
  pay: string;
}

export function asPayment(section: LoadedSection, words: ExchangeWords): LoadedSection {
  if (section.id !== EXCHANGE) return section;
  const at = (key: string) => section.columns.findIndex((column) => column.key === key);
  const [get, pay, rate] = [at("from"), at("to"), at("rate")];
  if (get < 0 || pay < 0 || rate < 0) return section;
  return {
    ...section,
    columns: [
      { ...section.columns[get], label: words.get },
      { ...section.columns[pay], label: words.pay },
    ],
    rows: section.rows.map((row) => {
      const [paid, amount] = [row[pay], row[rate]];
      const got = Array.isArray(row[get]) ? row[get].map((item) => ({ ...item, qty: item.qty ?? 1 })) : row[get];
      const priced =
        Array.isArray(paid) && typeof amount === "number" ? paid.map((item) => ({ ...item, qty: amount })) : paid;
      return [got, priced];
    }),
  };
}

export async function currencySections(currency: Currency, locale: Locale, words: ExchangeWords): Promise<LoadedSection[]> {
  const name = (currency.name.eng ?? "").trim().toLowerCase();
  const [table, named] = await Promise.all([
    loadTable("currencies", locale, ["exchange", "packs"]),
    namedEntities(["currency"]),
  ]);
  return (table?.sections ?? [])
    .map((section) => asPayment(onlyAbout(linkNamed(section, named), name), words))
    .filter((section) => section.rows.length > 0);
}

export function CurrencyTable({ section, locale }: { section: LoadedSection; locale: Locale }) {
  return <StackedTable columns={section.columns} rows={section.rows} lang={HTML_LANG[locale]} everyAmount={section.id === EXCHANGE} />;
}
