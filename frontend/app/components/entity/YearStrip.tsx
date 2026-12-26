"use client";

import { useLocale, useTranslations } from "next-intl";
import { useServerClock } from "@/app/components/server/server-clock";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { cn } from "@/lib/cn";
import { monthsInSeason, seasonSpans, seasonTurn } from "@/lib/year-strip";
import type { Season } from "@/types/game-data";

const LEAP_YEAR = 2024;
const MONTH_SIGN = /(?<=\d)[月월]$/u;

export function YearStrip({ seasons }: { seasons: readonly Season[] }) {
  const locale = useLocale() as Locale;
  const t = useTranslations("detail");
  const today = useServerClock();
  const lang = HTML_LANG[locale];
  const dated = (options: Intl.DateTimeFormatOptions, month: number, day = 1) =>
    new Intl.DateTimeFormat(lang, { ...options, timeZone: "UTC" }).format(new Date(Date.UTC(LEAP_YEAR, month - 1, day)));
  const month = (at: number) => dated({ month: "long" }, at);
  const spans = seasonSpans(seasons);
  const turn = today ? seasonTurn(seasons, today) : null;
  return (
    <div className="mt-4 max-w-[35rem]">
      <div aria-hidden className="grid grid-cols-12 gap-0.5">
        {monthsInSeason(seasons).map((on, at) => (
          <div key={at} className="text-center text-micro text-muted">
            <i
              className={cn(
                "block h-[1.375rem] rounded-[5px]",
                on ? "bg-hour-on" : "bg-panel-edge",
                today?.month === at + 1 && "outline-2 outline-offset-1 outline-ink",
              )}
            />
            <span className="mt-1 block whitespace-nowrap">{dated({ month: "narrow" }, at + 1).replace(MONTH_SIGN, "")}</span>
          </div>
        ))}
      </div>
      <p className="mt-2 text-small">
        {t("yearStrip.out", {
          seasons: new Intl.ListFormat(lang, { type: "conjunction" }).format(
            spans.map(({ season }) => t(`yearStrip.season.${season}`)),
          ),
          months: spans
            .map(({ first, last }) => t("yearStrip.months", { first: month(first), last: month(last) }))
            .join(", "),
        })}
      </p>
      <p className="mt-1 min-h-[2lh] text-small font-bold sm:min-h-[1lh]">
        {turn &&
          t(turn.out ? "yearStrip.inSeason" : "yearStrip.outOfSeason", {
            date: dated({ month: "long", day: "numeric" }, turn.month, turn.day),
          })}
      </p>
    </div>
  );
}
