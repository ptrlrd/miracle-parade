import { getTranslations } from "next-intl/server";
import { PlainTable } from "@/app/components/data/PlainTable";
import { HairDyeGrid } from "@/app/components/data/visuals/HairDyeGrid";
import { LeafHeading, LongRows } from "@/app/components/ui";
import { LONG_ROWS_OVER } from "@/lib/long-rows";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import type { DataSection, DataTable } from "@/lib/data-tables";
import { shownTable } from "@/lib/data-view";
import { localize } from "@/lib/localize";
import type { Entity } from "@/types/game-data";

const PAIRS = "combinations";
const SUMMARY_SECTIONS = ["by-dye", "flowers"] as const;
const RULES = "rules";

export async function HairDyeSection({
  table,
  locale,
  lookup,
}: {
  table: DataTable;
  locale: Locale;
  lookup: (id: string) => Entity | undefined;
}) {
  const t = await getTranslations("flowers");
  const pairs = table.sections.find((section) => section.id === PAIRS);
  const rules = table.sections.find((section) => section.id === RULES);
  const summaries = SUMMARY_SECTIONS.flatMap((id) => table.sections.find((section) => section.id === id) ?? []);
  const lang = HTML_LANG[locale];

  const view = (section: DataSection) => {
    const shown = shownTable(section.columns, section.rows, locale, lookup);
    return <PlainTable columns={shown.columns} rows={shown.rows} lang={lang} />;
  };

  return (
    <section id="hair-dye" aria-labelledby="hair-dye-title" className="scroll-mt-20">
      <LeafHeading id="hair-dye-title" title={t("hairDyeTitle")} variant="article" />
      <p className="mb-3 max-w-measure text-small">{localize(table.intro ?? {}, locale)}</p>
      <div className="flex flex-col gap-4">
        {pairs && (
          <HairDyeGrid table={table} section={pairs} locale={locale} lookup={lookup} />
        )}
        {rules && (
          <div>
            <h3 className="mb-2 font-display text-subhead font-extrabold">{localize(rules.title, locale)}</h3>
            {view(rules)}
          </div>
        )}
        {summaries.map((section) => (
          <div key={section.id}>
            <h3 className="mb-2 font-display text-subhead font-extrabold">
              {localize(section.title, locale)}{" "}
              <span className="text-small font-bold text-muted tabular-nums">{section.rows.length}</span>
            </h3>
            {section.rows.length >= LONG_ROWS_OVER ? (
              <LongRows total={section.rows.length}>{view(section)}</LongRows>
            ) : (
              view(section)
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
