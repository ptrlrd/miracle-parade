"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMinute } from "@/app/components/calendar/minute-clock";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { serverDateText, serverDaysUntil } from "@/lib/server-clock";
import { useServer } from "./server-store";

export function SeasonDaysLeft({
  season,
  ending,
  overNote,
  className,
}: {
  season: string;
  ending: { at: number; over: boolean };
  overNote?: string;
  className?: string;
}) {
  const t = useTranslations("server");
  const lang = HTML_LANG[useLocale() as Locale];
  const server = useServer();
  const minute = useMinute();
  const now = minute === null ? null : minute * 60_000;
  const over = now === null ? ending.over : now > ending.at;
  const date = serverDateText(ending.at, server, lang, over);
  return (
    <p className={className}>
      {over
        ? t("seasonEnded", { season, date })
        : now === null
          ? t("seasonEnds", { season, date })
          : t("seasonDaysLeft", { season, date, days: serverDaysUntil(ending.at, now, server) })}
      {over && overNote ? ` ${overNote}` : null}
    </p>
  );
}
