import { getLocale, getTranslations } from "next-intl/server";
import { DetailsSection } from "@/app/components/data/DetailsSection";
import { StackedTable } from "@/app/components/data/StackedTable";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { leadWith, loadTable } from "@/lib/data-blocks";

export async function GroundDecals() {
  const locale = (await getLocale()) as Locale;
  const [table, t] = await Promise.all([
    loadTable("ranks-and-collectibles", locale, ["ground-decals"]),
    getTranslations("groundDecals"),
  ]);
  const section = table?.sections[0];
  if (!section) return null;
  const { columns, rows } = leadWith(section, "decal");
  return (
    <DetailsSection summary={t("title", { count: section.rows.length })} id="ground-decals">
      <p className="max-w-measure text-small">{t("lead")}</p>
      <StackedTable columns={columns} rows={rows} lang={HTML_LANG[locale]} />
    </DetailsSection>
  );
}
