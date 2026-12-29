import type { Metadata } from "next";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import {
  AchievementList,
  type AchievementLabels,
  type ShownAchievement,
} from "@/app/components/achievements/AchievementList";
import { MarkTarget } from "@/app/components/achievements/MarkTarget";
import { TitleGroups } from "@/app/components/achievements/TitleGroups";
import { PageData } from "@/app/components/server/PageData";
import { SharePage } from "@/app/components/share/SharePage";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { withMessages } from "@/app/components/shell/withMessages";
import { JumpRow, LeafHeading } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import {
  ACHIEVEMENTS_TABLE,
  achievementAnchor,
  achievementPage,
  goalEntityName,
  groupAchievements,
  TITLES_TABLE,
} from "@/lib/achievements";
import { namedEntities } from "@/lib/data-blocks";
import { getDataTable } from "@/lib/data-tables";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { groupTitles } from "@/lib/player-titles";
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
    getDataTable(TITLES_TABLE).catch(() => null),
    namedEntities(["critter", "clothing", "outfit-set", "shop"]),
  ]);
  const label = (key: string) => {
    const column = table?.sections[0]?.columns.find((each) => each.key === key);
    return column ? localize(column.label, locale) : "";
  };
  const labels: AchievementLabels = {
    name: label("name"),
    goal: label("goal"),
    count: label("count"),
    points: label("points"),
  };
  const groups = (table?.sections ?? []).map((section) => ({
    id: section.id,
    title: localize(section.title, locale),
    rows: groupAchievements(section, locale).map((achievement): ShownAchievement => {
      const entityName = goalEntityName(achievement.goalEnglish);
      const entity = entityName ? named(entityName) : undefined;
      return {
        ...achievement,
        id: achievementAnchor(achievement.english),
        goalHref: (entity ? entityHref(entity) : achievementPage(achievement.goalEnglish)) ?? undefined,
        icon: entity?.icon ?? undefined,
      };
    }),
  }));
  const titleGroups = titles?.sections[0] ? groupTitles(titles.sections[0], locale) : [];
  const titleCount = titleGroups.reduce((sum, group) => sum + group.count, 0);
  const shown = groups.flatMap((group) => group.rows);
  const allPoints = shown.reduce((sum, row) => sum + row.points, 0);
  const chips = [
    ...groups.map((group) => ({ id: group.id, label: group.title, count: group.rows.length })),
    ...(titleCount > 0 ? [{ id: "titles", label: t("achievements.titlesTitle"), count: titleCount }] : []),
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
        lead={t("toolsPage.items.achievements.body")}
        count={
          shown.length > 0
            ? `${format.number(shown.length)} · ${t("achievements.totalPoints")}: ${format.number(allPoints)}`
            : undefined
        }
        inlineActions
        actions={<SharePage title={t("achievements.title")} />}
      />
      <PageBody tight>
        <MarkTarget />
        {chips.length > 1 && <JumpRow label={t("achievements.sections")} chips={chips} />}
        {groups.length === 0 && (
          <p className="rounded-ctl bg-note px-3.5 py-2.5 font-bold">{t("achievements.unavailable")}</p>
        )}
        <div className="flex flex-col gap-7 sm:gap-10">
          {groups.map((group) => (
            <section key={group.id} id={group.id} aria-labelledby={`${group.id}-title`} className="scroll-mt-24">
              <LeafHeading
                id={`${group.id}-title`}
                title={group.title}
                tone="action"
                variant="article"
                count={group.rows.length}
                className="mb-1 sm:mb-3"
              />
                <AchievementList achievements={group.rows} labels={labels} />
            </section>
          ))}
          {titleCount > 0 && (
            <section id="titles" aria-labelledby="titles-title" className="scroll-mt-24">
              <LeafHeading
                id="titles-title"
                title={t("achievements.titlesTitle")}
                tone="action"
                variant="article"
                count={titleCount}
                className="mb-1 sm:mb-3"
              />
              <p className="mb-3 max-w-measure text-small">{t("achievements.titlesLead")}</p>
              <div id="titles-list" className="scroll-mt-24">
                <TitleGroups groups={titleGroups} />
              </div>
            </section>
          )}
        </div>
      </PageBody>
    </>
  );
}

export default withMessages(["achievements"], AchievementsPage);
