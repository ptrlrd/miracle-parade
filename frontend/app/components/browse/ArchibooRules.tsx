import { getLocale, getTranslations } from "next-intl/server";
import { DetailsSection } from "@/app/components/data/DetailsSection";
import { StackedTable } from "@/app/components/data/StackedTable";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { linkNamed, loadTable, namedEntities, type LoadedSection } from "@/lib/data-blocks";
import { keepsakeSectionRows } from "@/lib/keepsake-links";

export async function ArchibooRules() {
  const locale = (await getLocale()) as Locale;
  const [table, keepsakes, named, t] = await Promise.all([
    loadTable("ranks-and-collectibles", locale, ["archiboo-colors", "archiboo-status"]),
    loadTable("neighbor-keepsakes", locale, ["archiboos"]),
    namedEntities(["currency"]),
    getTranslations("archiboos"),
  ]);
  const sections: LoadedSection[] = [
    ...(table?.sections ?? []),
    ...(keepsakes?.sections ?? []).map((section) => keepsakeSectionRows(section)),
  ];
  if (sections.length === 0) return null;
  return (
    <DetailsSection summary={t("title")} id="archiboos">
      <p className="max-w-measure text-small">{t("lead")}</p>
      {sections.map((raw) => {
        const section = linkNamed(raw, named);
        return (
          <div key={section.id}>
            <h2 className="mb-2 text-subhead">{section.title}</h2>
            <StackedTable columns={section.columns} rows={section.rows} lang={HTML_LANG[locale]} />
          </div>
        );
      })}
    </DetailsSection>
  );
}
