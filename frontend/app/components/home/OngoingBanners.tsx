"use client";

import { useSyncExternalStore } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useServer } from "@/app/components/server/server-store";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { bannerEnd, type Banner } from "@/lib/banners";

function subscribeMinute(onChange: () => void): () => void {
  const timer = window.setInterval(onChange, 60_000);
  return () => window.clearInterval(timer);
}

const currentMinute = () => Math.floor(Date.now() / 60_000);
const serverNull = () => null;

export default function OngoingBanners({
  banners,
  limit,
  phoneLimit,
  className,
}: {
  banners: Banner[];
  limit?: number;
  phoneLimit?: number;
  className?: string;
}) {
  const t = useTranslations("home");
  const locale = useLocale() as Locale;
  const server = useServer();
  const minute = useSyncExternalStore(
    subscribeMinute,
    currentMinute,
    serverNull,
  );

  if (minute === null)
    return <p className="min-h-16 text-fine text-muted">{t("loading")}</p>;
  const now = minute * 60_000;
  const date = new Intl.DateTimeFormat(HTML_LANG[locale], {
    month: "short",
    day: "numeric",
  });
  const live = banners
    .map((banner) => ({ banner, end: bannerEnd(banner, server) }))
    .filter(({ end }) => end > now)
    .sort((a, b) => a.end - b.end)
    .slice(0, limit);
  if (live.length === 0)
    return <p className="text-small text-muted">{t("bannersNone")}</p>;

  return (
    <ul className={cn("flex flex-col gap-2", className)}>
      {live.map(({ banner, end }, at) => {
        const hours = Math.floor((end - now) / 3_600_000);
        const left =
          hours >= 48
            ? t("bannerDays", { count: Math.floor(hours / 24) })
            : hours >= 1
              ? t("bannerHours", { count: hours })
              : t("bannerSoon");
        const card = (
          <>
            {banner.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={banner.image}
                alt=""
                loading="lazy"
                decoding="async"
                className="absolute inset-0 size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
            )}
            {banner.image && (
              <span
                aria-hidden
                className="absolute inset-0 bg-linear-to-t from-scrim via-scrim/40 to-transparent"
              />
            )}
            <span className="relative min-w-0">
              <span className="block font-bold">{banner.name}</span>
              {banner.contents && (
                <span className="block text-fine opacity-85">
                  {banner.contents}
                </span>
              )}
            </span>
            <span className="relative flex-none text-right">
              <span
                className={cn(
                  "block font-display text-lead font-extrabold tabular-nums",
                  hours < 72 && !banner.image && "text-tag-warning-ink",
                )}
              >
                {left}
              </span>
              <span className="block text-fine opacity-85">
                {t("bannerUntil", { date: date.format(new Date(end)) })}
              </span>
            </span>
          </>
        );
        const look = banner.image
          ? "group relative isolate flex min-h-24 items-end justify-between gap-3 overflow-hidden rounded-ctl px-3 py-2.5 text-snow"
          : "flex items-center justify-between gap-3 rounded-ctl border-2 border-line bg-paper px-3 py-2";
        return (
          <li
            key={`${banner.name}-${banner.date}`}
            className={cn(phoneLimit !== undefined && at >= phoneLimit && "max-lg:hidden")}
          >
            {banner.href ? (
              <Link
                href={banner.href}
                className={cn(
                  look,
                  "focus-visible:outline-2",
                  !banner.image && "hover:border-line-strong",
                )}
              >
                {card}
              </Link>
            ) : (
              <div className={look}>{card}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
