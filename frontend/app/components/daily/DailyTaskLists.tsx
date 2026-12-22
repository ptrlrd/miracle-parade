import { getLocale, getTranslations } from "next-intl/server";
import { DetailsSection } from "@/app/components/data/DetailsSection";
import { JumpRow } from "@/app/components/ui/JumpRow";
import { StackedTable } from "@/app/components/data/StackedTable";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { leadWith, linkNamed, loadTable, namedEntities } from "@/lib/data-blocks";
import { DAILY_TABLE } from "@/lib/daily-footprints";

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
    namedEntities(["currency", "item", "furniture", "clothing"]),
    getTranslations("beatBoogie"),
    getTranslations("daily"),
  ]);
  if (!table) return null;
  return (
    <div className="flex flex-col gap-6">
      <JumpRow
        label={td("taskListsJump")}
        sticky={false}
        chips={table.sections.map((section) => ({ id: `tasks-${section.id}`, label: section.title, count: section.rows.length }))}
      />
      {table.sections.map((raw) => {
        const section = linkNamed(raw, named);
        const { columns, rows } = leadWith(section, LEAD_COLUMN[section.id] ?? "task");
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
            <StackedTable columns={columns} rows={rows} lang={HTML_LANG[locale]} />
          </DetailsSection>
        );
      })}
    </div>
  );
}
