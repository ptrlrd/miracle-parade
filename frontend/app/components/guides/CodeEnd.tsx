"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMinute } from "@/app/components/calendar/minute-clock";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { codeEndText, endsSoon } from "@/lib/redeem-codes";

export function CodeEnd({ until, open, sentence }: { until: string; open: boolean; sentence: boolean }) {
  const t = useTranslations("codes");
  const lang = HTML_LANG[useLocale() as Locale];
  const minute = useMinute();
  const soon = open && minute !== null && endsSoon(until, minute * 60_000);
  const date = codeEndText(until, lang, soon, minute === null ? "UTC" : undefined);
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      {soon && (
        <span className="rounded-ctl bg-tag-warning px-2.5 py-px text-fine font-extrabold whitespace-nowrap text-tag-warning-ink">
          {t("endsSoon")}
        </span>
      )}
      <time dateTime={until} className="whitespace-nowrap">{sentence ? t("untilDate", { date }) : date}</time>
    </span>
  );
}
