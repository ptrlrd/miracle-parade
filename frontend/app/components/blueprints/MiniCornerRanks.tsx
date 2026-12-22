import { getLocale, getTranslations } from "next-intl/server";
import { SectionBlock } from "@/app/components/data/SectionBlock";
import { LeafHeading } from "@/app/components/ui";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { leadWith, linkNamed, loadTable, namedEntities } from "@/lib/data-blocks";

export async function MiniCornerRanks() {
  const locale = (await getLocale()) as Locale;
  const [table, named, t] = await Promise.all([
    loadTable("ranks-and-collectibles", locale, ["minicorner-level", "minicorner-like-rewards"]),
    namedEntities(["currency", "item", "furniture", "clothing"]),
    getTranslations("blueprints"),
  ]);
  if (!table || table.sections.length === 0) return null;
  return (
    <section id="ranks" aria-labelledby="ranks-title" className="flex scroll-mt-24 flex-col gap-6">
      <div>
        <LeafHeading id="ranks-title" title={t("ranksTitle")} />
        <p className="max-w-measure text-small">{t("ranksLead")}</p>
      </div>
      {table.sections.map((raw) => {
        const section = linkNamed(raw, named);
        return (
          <SectionBlock
            key={section.id}
            section={{ ...section, ...leadWith(section, "name") }}
            lang={HTML_LANG[locale]}
            tone="furniture"
          />
        );
      })}
    </section>
  );
}
