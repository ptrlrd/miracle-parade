"use client";

import { useMemo, useSyncExternalStore } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { ArrowRight } from "lucide-react";
import { useVisitorClock } from "@/app/components/home/clock";
import { birthdayDate, birthdayOutlook, type TodayNeighbor } from "@/app/components/home/today";
import { ServerPicker } from "@/app/components/server/ServerPicker";
import { useServer } from "@/app/components/server/server-store";
import { IconTile, Tag } from "@/app/components/ui";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { BANNER_GUIDE_SLUG, type Banner } from "@/lib/banners";
import { entityHref } from "@/lib/entity-links";
import {
  clockItems,
  timeLeft,
  type ClockItem,
  type ClockKind,
  type ClockWindow,
} from "@/lib/event-clock";

const BIRTHDAY_DAYS = 14;
const SOON_MS = 72 * 3_600_000;

const KIND_HREF: Record<ClockKind, string> = {
  banner: `/guides/${BANNER_GUIDE_SLUG}`,
  season: "/calendar",
  market: "/calendar",
  reset: "/dailies",
};

function subscribeSecond(onChange: () => void): () => void {
  const timer = window.setInterval(onChange, 1000);
  return () => window.clearInterval(timer);
}

const currentMinute = () => Math.floor(Date.now() / 60_000);
const serverNull = () => null;

export function EventClock({
  banners,
  windows,
  neighbors,
}: {
  banners: Banner[];
  windows: ClockWindow[];
  neighbors: TodayNeighbor[];
}) {
  const t = useTranslations("events");
  const hs = useTranslations("home");
  const format = useSiteFormatter();
  const locale = useLocale() as Locale;
  const server = useServer();
  const minute = useSyncExternalStore(subscribeSecond, currentMinute, serverNull);
  const today = useVisitorClock();
  const birthdays = useMemo(
    () => (today ? birthdayOutlook(neighbors, today, BIRTHDAY_DAYS).soon : []),
    [neighbors, today],
  );

  if (minute === null) return <p className="min-h-40 text-fine text-muted">{t("loading")}</p>;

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
  const whenLabel = (days: number) =>
    days === 0 ? hs("birthdayToday") : days === 1 ? hs("birthdayTomorrow") : hs("birthdayIn", { days });

  return (
    <div className="flex flex-col gap-6">
      <ServerPicker className="flex items-center" />
      <section aria-labelledby="clock-list">
        <h2 id="clock-list" className="mb-2.5 text-subhead">
          {t("listTitle")}
        </h2>
        <ul className="flex flex-col gap-2.5">
          {items.map((item) => (
            <li
              key={item.key}
              className="panel flex flex-wrap items-center justify-between gap-x-4 gap-y-2"
            >
              <div className="min-w-0 flex-1 basis-56">
                <Tag>{t(`kind.${item.kind}`)}</Tag>
                <p className="mt-1.5 font-display text-lead leading-tight font-extrabold break-words">
                  {item.kind === "reset" ? t("dailyReset") : item.title}
                </p>
                {item.detail && <p className="text-fine break-words text-muted">{item.detail}</p>}
                <Link
                  href={KIND_HREF[item.kind]}
                  className="link mt-1 inline-flex items-center gap-1 text-fine font-bold"
                >
                  {t(`more.${item.kind}`)}
                  <ArrowRight aria-hidden className="size-3.5" strokeWidth={2.6} />
                </Link>
              </div>
              <div className="flex-none sm:text-right">
                <p className="text-fine font-bold text-muted">{t(`phase.${item.phase}`)}</p>
                <p
                  role="timer"
                  className={`font-display text-heading leading-none font-extrabold tabular-nums ${
                    item.kind !== "reset" && item.at - now < SOON_MS ? "text-tag-warning-ink" : ""
                  }`}
                >
                  {left(item)}
                </p>
                <p className="mt-1 text-fine text-muted">
                  <time dateTime={new Date(item.at).toISOString()}>
                    {localTime.format(new Date(item.at))}
                  </time>
                </p>
              </div>
            </li>
          ))}
        </ul>
        <p className="mt-2.5 max-w-measure text-fine text-muted">{t("localNote")}</p>
      </section>

      {neighbors.length > 0 && (
        <section aria-labelledby="clock-birthdays">
          <h2 id="clock-birthdays" className="mb-2.5 text-subhead">
            {t("birthdaysTitle", { days: BIRTHDAY_DAYS })}
          </h2>
          {birthdays.length === 0 ? (
            <p className="text-small text-muted">{t("birthdaysNone", { days: BIRTHDAY_DAYS })}</p>
          ) : (
            <ul className="grid gap-2.5 sm:grid-cols-2">
              {birthdays.map(({ neighbor, days }) => (
                <li key={neighbor.slug} className="panel flex items-center gap-3">
                  <IconTile entity={neighbor.art} size="sm" />
                  <span className="min-w-0 flex-1">
                    <Link
                      href={entityHref({ kind: "neighbor", slug: neighbor.slug })}
                      className="link font-bold break-words"
                    >
                      {neighbor.name}
                    </Link>
                    <span className="block text-fine text-muted">
                      {format.dateTime(birthdayDate(neighbor.birthday), {
                        month: "long",
                        day: "numeric",
                        timeZone: "UTC",
                      })}
                    </span>
                  </span>
                  <span
                    className={`flex-none text-small font-extrabold ${days === 0 ? "text-tag-warning-ink" : ""}`}
                  >
                    {whenLabel(days)}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2.5 text-fine">
            <Link href="/calendar" className="link font-bold">
              {t("birthdaysAll")}
            </Link>
          </p>
        </section>
      )}
    </div>
  );
}
