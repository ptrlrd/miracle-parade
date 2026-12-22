import type { Metadata } from "next";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { DetailsSection } from "@/app/components/data/DetailsSection";
import { StackedTable } from "@/app/components/data/StackedTable";
import { PageData } from "@/app/components/server/PageData";
import { SharePage } from "@/app/components/share/SharePage";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { withMessages } from "@/app/components/shell/withMessages";
import { JumpRow, LeafHeading } from "@/app/components/ui";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import {
  ACHIEVEMENTS_TABLE,
  achievementPage,
  goalEntityName,
  groupAchievements,
  TITLES_TABLE,
} from "@/lib/achievements";
import { namedEntities, loadTable } from "@/lib/data-blocks";
import { getDataTable } from "@/lib/data-tables";
import type { ShownCell, ShownColumn } from "@/lib/data-view";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("achievements");
  return pageMetadata("/achievements", { title: t("pageTitle"), description: t("lead") });
}

async function AchievementsPage() {
  const locale = (await getLocale()) as Locale;
  const [t, format, table, titles, named] = await Promise.all([
    getTranslations(),
    getFormatter(),
    getDataTable(ACHIEVEMENTS_TABLE).catch(() => null),
    loadTable(TITLES_TABLE, locale),
    namedEntities(["critter", "clothing", "outfit-set", "shop"]),
  ]);
  const label = (sectionId: string, key: string) => {
    const column = table?.sections
      .find((section) => section.id === sectionId)
      ?.columns.find((each) => each.key === key);
    return column ? localize(column.label, locale) : "";
  };
  const groups = (table?.sections ?? []).map((section) => {
    const achievements = groupAchievements(section, locale);
    const columns: ShownColumn[] = [
      { key: "name", label: label(section.id, "name"), type: "text" },
      { key: "goal", label: label(section.id, "goal"), type: "items" },
      { key: "tiers", label: t("achievements.tiers"), type: "items" },
      { key: "points", label: t("achievements.totalPoints"), type: "number" },
    ];
    const rows: ShownCell[][] = achievements.map((achievement) => {
      const entityName = goalEntityName(achievement.goalEnglish);
      const entity = entityName ? named(entityName) : undefined;
      const page = entity ? entityHref(entity) : achievementPage(achievement.goalEnglish);
      return [
        achievement.name,
        [{ name: achievement.goal, ...(page ? { href: page } : {}), ...(entity?.icon ? { icon: entity.icon } : {}) }],
        achievement.tiers.map((tier) => ({
          name: t("achievements.tierLine", {
            tier: tier.tier,
            count: format.number(tier.count),
            points: format.number(tier.points),
          }),
        })),
        achievement.points,
      ];
    });
    return { id: section.id, title: localize(section.title, locale), columns, rows };
  });
  const titleSection = titles?.sections[0];
  const chips = [
    ...groups.map((group) => ({ id: group.id, label: group.title, count: group.rows.length })),
    ...(titleSection ? [{ id: "titles", label: t("achievements.titlesTitle"), count: titleSection.rows.length }] : []),
  ];

  return (
    <>
      <PageData
        href="/achievements"
        titleKey="achievements.title"
        descriptionKey="achievements.lead"
        kind="CollectionPage"
        parent={{ href: "/systems/progress", nameKey: "systems.items.progress.name" }}
      />
      <PageBand
        tone="section-action"
        crumb={{ href: "/systems/progress", label: t("systems.items.progress.name") }}
        title={t("achievements.title")}
        lead={t("achievements.lead")}
        actions={<SharePage title={t("achievements.title")} />}
      />
      <PageBody>
        {chips.length > 1 && <JumpRow label={t("achievements.sections")} chips={chips} />}
        {groups.length === 0 && (
          <p className="rounded-ctl bg-note px-3.5 py-2.5 font-bold">{t("achievements.unavailable")}</p>
        )}
        {groups.map((group) => (
          <section key={group.id} id={group.id} aria-labelledby={`${group.id}-title`} className="scroll-mt-24">
            <LeafHeading
              id={`${group.id}-title`}
              title={group.title}
              tone="action"
              variant="article"
              count={group.rows.length}
            />
            <StackedTable columns={group.columns} rows={group.rows} lang={HTML_LANG[locale]} />
          </section>
        ))}
        {titleSection && (
          <section id="titles" aria-labelledby="titles-title" className="scroll-mt-24">
            <LeafHeading
              id="titles-title"
              title={t("achievements.titlesTitle")}
              tone="action"
              variant="article"
              count={titleSection.rows.length}
            />
            <p className="mb-3 max-w-measure text-small">{t("achievements.titlesLead")}</p>
            <DetailsSection summary={t("achievements.titlesSummary", { count: titleSection.rows.length })} id="titles-list">
              <StackedTable columns={titleSection.columns} rows={titleSection.rows} lang={HTML_LANG[locale]} />
            </DetailsSection>
          </section>
        )}
      </PageBody>
    </>
  );
}

export default withMessages(["achievements"], AchievementsPage);
