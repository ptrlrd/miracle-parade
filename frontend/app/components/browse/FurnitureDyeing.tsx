import { getLocale, getTranslations } from "next-intl/server";
import { DetailsSection } from "@/app/components/data/DetailsSection";
import { StackedTable } from "@/app/components/data/StackedTable";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { loadTable } from "@/lib/data-blocks";

export async function FurnitureDyeing() {
  const locale = (await getLocale()) as Locale;
  const table = await loadTable("furniture-dyeing", locale);
  if (!table) return null;
  const t = await getTranslations("furnitureDyeing");
  const rules = table.sections.find((section) => section.id === "how-it-works");
  const sets = table.sections.find((section) => section.id === "dyeable");
  const pieces = sets?.source.rows.reduce((sum, row) => sum + (typeof row.count === "number" ? row.count : 0), 0) ?? 0;
  return (
    <DetailsSection summary={t("title")} id="dyeing">
      {table.intro && <p className="max-w-measure">{table.intro}</p>}
      {rules && <StackedTable columns={rules.columns} rows={rules.rows} lang={HTML_LANG[locale]} />}
      {sets && (
        <div>
          <h2 className="mb-2 text-subhead">{t("setsTitle", { count: pieces })}</h2>
          <StackedTable columns={sets.columns} rows={sets.rows} lang={HTML_LANG[locale]} />
        </div>
      )}
    </DetailsSection>
  );
}
