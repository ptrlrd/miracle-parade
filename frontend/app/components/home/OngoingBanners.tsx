"use client";

import { useSyncExternalStore, type ReactNode } from "react";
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

export interface LiveBanner {
  banner: Banner;
  end: number;
  hours: number;
}

export function useLiveBanners(banners: Banner[]): LiveBanner[] | null {
  const server = useServer();
  const minute = useSyncExternalStore(subscribeMinute, currentMinute, serverNull);
  if (minute === null) return null;
  const now = minute * 60_000;
  return banners
    .map((banner) => ({ banner, end: bannerEnd(banner, server) }))
    .filter(({ end }) => end > now)
    .sort((a, b) => a.end - b.end)
    .map(({ banner, end }) => ({ banner, end, hours: Math.floor((end - now) / 3_600_000) }));
}

export function useTimeLeft(): (hours: number) => string {
  const t = useTranslations("home");
  return (hours) =>
    hours >= 48
      ? t("bannerDays", { count: Math.floor(hours / 24) })
      : hours >= 1
        ? t("bannerHours", { count: hours })
        : t("bannerSoon");
}

export default function OngoingBanners({
  banners,
  limit,
  row,
  className,
  href,
}: {
  banners: Banner[];
  href?: string;
  limit?: number;
  row?: boolean;
  className?: string;
}) {
  const t = useTranslations("home");
  const hi = useTranslations("homeIntro");
  const locale = useLocale() as Locale;
  const running = useLiveBanners(banners);
  const timeLeft = useTimeLeft();

  if (running === null)
    return (
      <p className="min-h-16 text-fine text-muted">
        {hi.rich("bannersPending", {
          link: (chunks: ReactNode) => (
            <Link href={href ?? "/starsea-call"} className="link">
              {chunks}
            </Link>
          ),
        })}
      </p>
    );
  const date = new Intl.DateTimeFormat(HTML_LANG[locale], {
    month: "short",
    day: "numeric",
  });
  const live = running.slice(0, limit);
  if (live.length === 0)
    return <p className="text-small text-muted">{t("bannersNone")}</p>;

  return (
    <ul className={cn(row ? "grid gap-3 sm:grid-cols-2 lg:grid-cols-4" : "flex flex-col gap-2", className)}>
      {live.map(({ banner, end, hours }) => {
        const left = timeLeft(hours);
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
          ? cn(row ? "min-h-36" : "min-h-24", "group relative isolate flex h-full items-end justify-between gap-3 overflow-hidden rounded-ctl px-3 py-2.5 text-snow")
          : "flex items-center justify-between gap-3 rounded-ctl border-2 border-line bg-paper px-3 py-2";
        return (
          <li key={`${banner.name}-${banner.date}`}>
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
