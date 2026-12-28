import { getLocale, getTranslations } from "next-intl/server";
import { DetailsSection } from "@/app/components/data/DetailsSection";
import { JumpRow } from "@/app/components/ui/JumpRow";
import { StackedTable } from "@/app/components/data/StackedTable";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { leadWith, linkNamed, loadTable, namedEntities } from "@/lib/data-blocks";
import { Spoken } from "@/app/components/entity/Spoken";
import { voices } from "@/i18n/voices";
import { DAILY_TABLE } from "@/lib/daily-footprints";
import { linkGoals, sharedReward, withoutReward } from "@/lib/daily-goals";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";

const BEAT_BOOGIE_TASK = /Beat Boogie|stage activity/i;

const LEAD_COLUMN: Readonly<Record<string, string>> = {
  footprints: "goal",
  "footprints-starter": "goal",
  "bazaar-first-tasks": "goal",
};

export async function DailyTaskLists() {
  const locale = (await getLocale()) as Locale;
  const [table, named, t, td] = await Promise.all([
    loadTable(DAILY_TABLE, locale),
    namedEntities(["currency", "item", "furniture", "clothing", "neighbor"]),
    getTranslations("beatBoogie"),
    getTranslations("daily"),
  ]);
  if (!table) return null;
  const { say } = await voices(locale);
  const rewardVoice = say("daily.footprints.sharedReward");
  const hrefOf = (name: string) => {
    const page = named(name);
    return page ? entityHref(page) : null;
  };
  return (
    <div className="flex flex-col gap-6">
      <JumpRow
        label={td("taskListsJump")}
        sticky={false}
        chips={table.sections.map((section) => ({ id: `tasks-${section.id}`, label: section.title, count: section.rows.length }))}
      />
      {table.sections.map((raw) => {
        const lead = LEAD_COLUMN[raw.id] ?? "task";
        const reward = sharedReward(raw);
        const rewardPage = reward && hrefOf(reward.name.eng ?? "");
        const rewardName = reward && localize(reward.name, rewardVoice.locale);
        const linked = linkGoals(linkNamed(raw, named), lead, hrefOf);
        const section = reward ? withoutReward(linked) : linked;
        const { columns, rows } = leadWith(section, lead);
        return (
          <DetailsSection
            key={section.id}
            id={`tasks-${section.id}`}
            summary={`${section.title} (${section.rows.length})`}
          >
            {BEAT_BOOGIE_TASK.test(JSON.stringify(section.source.rows)) && (
              <p className="text-small">
                <Link href="/beat-boogie" className="link font-extrabold">
                  {t("fromDailies")}
                </Link>
              </p>
            )}
            {reward && (
              <p className="prose-links max-w-measure">
                <Spoken locale={rewardVoice.locale}>
                  {rewardVoice.t.rich("daily.footprints.sharedReward", {
                    count: reward.count,
                    reward: () =>
                      rewardPage ? (
                        <Link href={rewardPage} className="link tap">
                          {rewardName}
                        </Link>
                      ) : (
                        rewardName
                      ),
                  })}
                </Spoken>
              </p>
            )}
            <StackedTable columns={columns} rows={rows} lang={HTML_LANG[locale]} />
          </DetailsSection>
        );
      })}
    </div>
  );
}
