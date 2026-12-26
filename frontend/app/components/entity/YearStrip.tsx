"use client";

import { useLocale, useTranslations } from "next-intl";
import { useServerClock } from "@/app/components/server/server-clock";
import type { Locale } from "@/i18n/locales";
import { cn } from "@/lib/cn";
import { monthDay, monthsInSeason, seasonTurn } from "@/lib/year-strip";
import type { Season } from "@/types/game-data";

const MONTH_SIGN = /(?<=\d)[月월]$/u;

export function YearStrip({ seasons, said, turnIn }: { seasons: readonly Season[]; said: string; turnIn: Locale }) {
  const locale = useLocale() as Locale;
  const t = useTranslations("detail");
  const today = useServerClock();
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
            <span className="mt-1 block whitespace-nowrap">{monthDay(locale, { month: "narrow" }, at + 1).replace(MONTH_SIGN, "")}</span>
          </div>
        ))}
      </div>
      <p className="mt-2 text-small">
        {said}
      </p>
      <p className="mt-1 min-h-[2lh] text-small font-bold sm:min-h-[1lh]">
        {turn &&
          t(turn.out ? "yearStrip.inSeason" : "yearStrip.outOfSeason", {
            date: monthDay(turnIn, { month: "long", day: "numeric" }, turn.month, turn.day),
          })}
      </p>
    </div>
  );
}
