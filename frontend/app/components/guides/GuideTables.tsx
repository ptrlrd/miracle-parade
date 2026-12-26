import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";
import { DetailsSection } from "@/app/components/data/DetailsSection";
import { StackedTable } from "@/app/components/data/StackedTable";
import { LeafHeading, type LeafTone } from "@/app/components/ui";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { linkNamed, loadTable, namedEntities } from "@/lib/data-blocks";
import { GUIDE_TABLES, writtenInText, type GuideTable } from "@/lib/guide-tables";
import type { TocEntry } from "@/lib/markdown";

export interface GuideAppendix {
  toc: TocEntry[];
  node: ReactNode;
}

function sectionAnchor(entry: GuideTable, sectionId: string): string {
  return entry.sectionIds === "bare" ? sectionId : `${entry.id}-${sectionId}`;
}

export async function guideAppendix(
  slug: string,
  locale: Locale,
  tone: LeafTone,
  text = "",
): Promise<GuideAppendix | null> {
  const wanted = GUIDE_TABLES[slug];
  if (!wanted) return null;
  const [t, loaded] = await Promise.all([
    getTranslations("guides"),
    Promise.all(
      wanted.map(async (entry) => {
        const [table, named] = await Promise.all([
          loadTable(entry.table, locale, entry.sections),
          entry.linkNames ? namedEntities(entry.linkNames) : null,
        ]);
        if (!table) return null;
        const sections = table.sections.filter((section) => entry.sectionIds === "bare" || !writtenInText(section, text));
        return { ...table, sections: named ? sections.map((section) => linkNamed(section, named)) : sections };
      }),
    ),
  ]);
  const blocks = wanted.flatMap((entry, at) => {
    const table = loaded[at];
    return table && table.sections.length > 0 ? [{ entry, table, title: t("dataHeading", { name: table.title }) }] : [];
  });
  if (blocks.length === 0) return null;
  return {
    toc: blocks.map(({ entry, title }) => ({ id: entry.id, title })),
    node: (
      <>
        {blocks.map(({ entry, table, title }) => (
          <section key={entry.id} aria-labelledby={entry.id} className="mt-10">
            <h2 id={entry.id} className="leaf-h2 scroll-mt-20">
              {title}
            </h2>
            {table.intro && <p className="mt-3 max-w-measure">{table.intro}</p>}
            <div className="mt-4 flex flex-col gap-6">
              {table.sections.map((section) => (
                <section
                  key={section.id}
                  id={sectionAnchor(entry, section.id)}
                  aria-labelledby={`${sectionAnchor(entry, section.id)}-title`}
                  className="scroll-mt-20"
                >
                  <LeafHeading
                    id={`${sectionAnchor(entry, section.id)}-title`}
                    as="h3"
                    title={section.title}
                    tone={tone}
                    variant="article"
                    count={section.rows.length}
                  />
                  {entry.collapsed?.includes(section.id) ? (
                    <DetailsSection collapsible summary={t("fullTable")}>
                      <StackedTable columns={section.columns} rows={section.rows} lang={HTML_LANG[locale]} />
                    </DetailsSection>
                  ) : (
                    <StackedTable columns={section.columns} rows={section.rows} lang={HTML_LANG[locale]} />
                  )}
                </section>
              ))}
            </div>
          </section>
        ))}
      </>
    ),
  };
}
