import type { Voices } from "@/i18n/voices";
import { monthDay, seasonSpans, winterRun } from "@/lib/year-strip";
import type { Season } from "@/types/game-data";

export function seasonSentence(seasons: readonly Season[], say: Voices["say"]): string {
  const run = winterRun(seasons);
  const { t, locale, list } = say(
    run ? "detail.yearStrip.outRun" : "detail.yearStrip.out",
    "detail.yearStrip.season.spring",
    "detail.yearStrip.months",
  );
  const month = (at: number) => monthDay(locale, { month: "long" }, at);
  const named = (each: readonly Season[]) => list(each.map((season) => t(`detail.yearStrip.season.${season}`)));
  if (run) {
    return t("detail.yearStrip.outRun", { first: month(run.first), last: month(run.last), seasons: named(run.seasons) });
  }
  const spans = seasonSpans(seasons);
  return t("detail.yearStrip.out", {
    seasons: named(spans.map((span) => span.season)),
    months: spans
      .map(({ first, last }) => t("detail.yearStrip.months", { first: month(first), last: month(last) }))
      .join(", "),
  });
}
