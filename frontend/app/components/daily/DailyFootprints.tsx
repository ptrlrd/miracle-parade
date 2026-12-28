import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/locales";
import { voices } from "@/i18n/voices";
import { Spoken } from "@/app/components/entity/Spoken";
import { SHOW_OFF_ID } from "@/lib/daily-goals";
import { getDataTable } from "@/lib/data-tables";
import { DAILY_TABLE, readDailyFootprints, type DailyExample } from "@/lib/daily-footprints";
import { DailyTaskLists } from "@/app/components/daily/DailyTaskLists";
import { LeafHeading } from "@/app/components/ui";

export async function DailyFootprints() {
  const locale = (await getLocale()) as Locale;
  const table = await getDataTable(DAILY_TABLE).catch(() => null);
  const read = readDailyFootprints(table, locale);
  if (!read) return null;

  const [t, format] = await Promise.all([getTranslations("daily.footprints"), getFormatter()]);
  const { say } = await voices(locale);
  const titled = say("daily.footprints.showOffTitle");
  const shown = say("daily.footprints.showOff");
  const examples = (list: DailyExample[]) => ({
    examples: () => (
      <>
        {Array.from(
          format.list(
            list.map((example) =>
              example.href ? (
                <Link key={example.text} href={example.href} className="link">
                  {t("quote", { text: example.text })}
                </Link>
              ) : (
                <span key={example.text}>{t("quote", { text: example.text })}</span>
              ),
            ),
            { type: "conjunction" },
          ),
        )}
      </>
    ),
  });

  return (
    <section id="footprints" aria-labelledby="footprints-title" className="scroll-mt-20 border-t-2 border-line pt-5">
      <LeafHeading id="footprints-title" title={t("title")} tone="action" />
      <div className="mt-2 flex max-w-measure flex-col gap-3">
        <p>
          {read.sets.reward
            ? t("intro", { perSet: read.perSet, reward: read.sets.reward })
            : t("introPlain", { perSet: read.perSet })}
        </p>
        {read.starter.count > 0 && read.starter.examples.length > 0 && (
          <p>{t.rich("starter", { count: read.starter.count, ...examples(read.starter.examples) })}</p>
        )}
        <p>{t.rich("sets", { count: read.sets.count, ...examples(read.sets.examples) })}</p>
        {read.mingle.count > 0 && read.mingle.examples.length > 0 && (
          <p>
            {read.mingle.reward
              ? t.rich("mingle", {
                  count: read.mingle.count,
                  reward: read.mingle.reward,
                  ...examples(read.mingle.examples),
                })
              : t.rich("minglePlain", { count: read.mingle.count, ...examples(read.mingle.examples) })}
          </p>
        )}
        <div>
          <h3 id={SHOW_OFF_ID} className="mb-1 scroll-mt-20">
            <Spoken locale={titled.locale}>{titled.t("daily.footprints.showOffTitle")}</Spoken>
          </h3>
          <p>
            <Spoken locale={shown.locale}>{shown.t("daily.footprints.showOff")}</Spoken>
          </p>
        </div>
      </div>
      <p className="mt-4 mb-2 max-w-measure text-small">{t("fullListBelow")}</p>
      <DailyTaskLists />
    </section>
  );
}
