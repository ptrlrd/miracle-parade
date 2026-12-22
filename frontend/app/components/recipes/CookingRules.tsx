import { getLocale, getTranslations } from "next-intl/server";
import { DetailsSection } from "@/app/components/data/DetailsSection";
import { PlainTable } from "@/app/components/data/PlainTable";
import { SectionBlock } from "@/app/components/data/SectionBlock";
import { LeafHeading } from "@/app/components/ui";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { CHEF_LEVELS_PATH } from "@/lib/chef-levels";
import { loadTable, type LoadedSection } from "@/lib/data-blocks";
import { getDataTable } from "@/lib/data-tables";
import { localize } from "@/lib/localize";

const SECTION_CLASS = "scroll-mt-24 border-t-2 border-line pt-5";

function byId(sections: LoadedSection[], id: string): LoadedSection | undefined {
  return sections.find((section) => section.id === id);
}

async function categoryCounts(locale: Locale): Promise<{ name: string; count: number }[]> {
  const table = await getDataTable("cooking").catch(() => null);
  const rows = table?.sections.find((section) => section.id === "dishes")?.rows ?? [];
  const counts = new Map<string, { name: string; count: number }>();
  for (const row of rows) {
    const category = typeof row.category === "object" && row.category !== null && !Array.isArray(row.category) ? row.category : null;
    const key = category?.eng ?? "";
    if (!category || !key) continue;
    const held = counts.get(key);
    if (held) held.count += 1;
    else counts.set(key, { name: localize(category, locale), count: 1 });
  }
  return [...counts.values()];
}

export async function CookingRules() {
  const locale = (await getLocale()) as Locale;
  const [table, categories, t] = await Promise.all([
    loadTable("cooking", locale, ["chef-levels", "proficiency", "cookware", "miracle-feasts", "miracle-feast-chance", "meal-effects"]),
    categoryCounts(locale),
    getTranslations("cookingRules"),
  ]);
  if (!table) return null;
  const lang = HTML_LANG[locale];
  const levels = byId(table.sections, "chef-levels");
  const proficiency = byId(table.sections, "proficiency");
  const cookware = byId(table.sections, "cookware");
  const feasts = byId(table.sections, "miracle-feasts");
  const chances = byId(table.sections, "miracle-feast-chance");
  const effects = byId(table.sections, "meal-effects");
  const total = categories.reduce((sum, each) => sum + each.count, 0);
  return (
    <div className="flex flex-col gap-5">
      {levels && (
        <SectionBlock
          section={levels}
          lang={lang}
          tone="recipes"
          id="chef-levels"
          className={SECTION_CLASS}
          lead={
            <p className="mb-3 max-w-measure text-small">
              {t("levelsLead")}{" "}
              <Link href={CHEF_LEVELS_PATH} className="link font-extrabold">
                {t("levelsLink")}
              </Link>
            </p>
          }
        />
      )}
      {proficiency && (
        <SectionBlock
          section={proficiency}
          lang={lang}
          tone="recipes"
          id="proficiency"
          className={SECTION_CLASS}
          lead={<p className="mb-3 max-w-measure text-small">{t("proficiencyLead")}</p>}
        />
      )}
      {cookware && (
        <SectionBlock
          section={cookware}
          lang={lang}
          tone="recipes"
          id="cookware"
          className={SECTION_CLASS}
          lead={<p className="mb-3 max-w-measure text-small">{t("cookwareLead")}</p>}
        />
      )}
      {categories.length > 0 && (
        <section id="dish-categories" aria-labelledby="dish-categories-title" className={SECTION_CLASS}>
          <LeafHeading id="dish-categories-title" title={t("categoriesTitle")} tone="recipes" variant="article" count={categories.length} />
          <p className="mb-3 max-w-measure text-small">{t("categoriesLead", { count: total })}</p>
          <PlainTable
            lang={lang}
            columns={[
              { key: "category", label: t("categoryColumn"), type: "text" },
              { key: "dishes", label: t("dishesColumn"), type: "number" },
            ]}
            rows={categories.map((each) => [each.name, each.count])}
          />
        </section>
      )}
      {feasts && (
        <SectionBlock
          section={feasts}
          lang={lang}
          tone="recipes"
          id="miracle-feasts"
          className={SECTION_CLASS}
          lead={<p className="mb-3 max-w-measure text-small">{t("feastsLead")}</p>}
        />
      )}
      {chances && (
        <DetailsSection summary={t("chanceTitle", { count: chances.rows.length })} id="miracle-feast-chance">
          <p className="max-w-measure text-small">{t("chanceLead")}</p>
          <PlainTable columns={chances.columns} rows={chances.rows} lang={lang} />
        </DetailsSection>
      )}
      {effects && (
        <SectionBlock
          section={effects}
          lang={lang}
          tone="recipes"
          id="meal-effects"
          className={SECTION_CLASS}
          lead={<p className="mb-3 max-w-measure text-small">{t("effectsLead")}</p>}
        />
      )}
    </div>
  );
}
