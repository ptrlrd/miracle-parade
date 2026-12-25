"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMinute } from "@/app/components/calendar/minute-clock";
import { HTML_LANG } from "@/i18n/locales";
import { cn } from "@/lib/cn";
import { serverTimeText } from "@/lib/server-clock";
import { ServerPicker } from "./ServerPicker";
import { useServer } from "./server-store";

const MINUTE_MS = 60_000;

export function ServerTime({ className }: { className?: string }) {
  const t = useTranslations("server");
  const lang = HTML_LANG[useLocale()];
  const server = useServer();
  const minute = useMinute(true);
  return (
    <div className={cn("flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1", className)}>
      <span className="min-h-5 min-w-60 text-fine text-muted tabular-nums">
        {minute !== null &&
          t("timeNow", { time: serverTimeText(minute * MINUTE_MS, server, lang), server: t(`names.${server}`) })}
      </span>
      <ServerPicker className="flex items-center" />
    </div>
  );
}
