"use client";

import { useLocale, useTranslations } from "next-intl";
import { ArrowRight } from "lucide-react";
import { useMinute } from "@/app/components/calendar/minute-clock";
import { ServerPicker } from "@/app/components/server/ServerPicker";
import { useServer } from "@/app/components/server/server-store";
import { LeafHeading } from "@/app/components/ui";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { BANNER_GUIDE_SLUG, type Banner } from "@/lib/banners";
import {
  clockItems,
  timeLeft,
  type ClockItem,
  type ClockKind,
  type ClockWindow,
} from "@/lib/event-clock";

const SOON_MS = 72 * 3_600_000;

const KIND_HREF: Record<ClockKind, string> = {
  banner: `/guides/${BANNER_GUIDE_SLUG}`,
  season: "/event-center#seasons",
  market: "/event-center#market",
  reset: "/dailies",
};

export function ComingUp({ banners, windows }: { banners: Banner[]; windows: ClockWindow[] }) {
  const t = useTranslations("events");
  const locale = useLocale() as Locale;
  const server = useServer();
  const minute = useMinute(true);

  const heading = (
    <LeafHeading
      id="clock-list"
      title={t("listTitle")}
      tone="action"
      variant="article"
      action={<ServerPicker className="flex items-center" />}
      className="flex-wrap gap-y-1.5"
    />
  );

  if (minute === null)
    return (
      <>
        {heading}
        <p className="min-h-40 text-fine text-muted">{t("loading")}</p>
      </>
    );

  const now = minute * 60_000;
  const items = clockItems({ banners, windows }, server, now);
  const localTime = new Intl.DateTimeFormat(HTML_LANG[locale], {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });
  const left = (item: ClockItem) => {
    const parts = timeLeft(item.at - now);
    if (parts.days > 0) return t("leftDays", parts);
    if (parts.hours > 0) return t("leftHours", parts);
    return parts.minutes > 0 ? t("leftMinutes", parts) : t("leftNow");
  };

  return (
    <>
      {heading}
      <ul className="flex flex-col divide-y-2 divide-dotted divide-line rounded-ctl border-2 border-line bg-paper">
        {items.map((item) => (
          <li
            key={item.key}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-3.5 py-2.5 sm:px-4"
          >
            <div className="min-w-0 flex-1 basis-52">
              <p className="leading-tight font-extrabold break-words">
                {item.kind === "reset" ? t("dailyReset") : item.title}
                <span className="ml-2 text-fine font-bold text-muted">{t(`kind.${item.kind}`)}</span>
              </p>
              {item.detail && <p className="text-fine break-words text-muted">{item.detail}</p>}
              <Link
                href={KIND_HREF[item.kind]}
                className="link inline-flex min-h-8 items-center gap-1 text-fine font-bold"
              >
                {t(`more.${item.kind}`)}
                <ArrowRight aria-hidden className="size-3.5" strokeWidth={2.6} />
              </Link>
            </div>
            <div className="flex-none text-right">
              <p className="text-fine text-muted">
                {t(`phase.${item.phase}`)}{" "}
                <span
                  role="timer"
                  className={`font-display text-lead font-extrabold tabular-nums ${
                    item.kind !== "reset" && item.at - now < SOON_MS ? "text-tag-warning-ink" : "text-ink"
                  }`}
                >
                  {left(item)}
                </span>
              </p>
              <p className="text-fine text-muted">
                <time dateTime={new Date(item.at).toISOString()}>{localTime.format(new Date(item.at))}</time>
              </p>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-2.5 max-w-measure text-fine text-muted">{t("localNote")}</p>
    </>
  );
}
