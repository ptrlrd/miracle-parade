"use client";

import { useMemo, useSyncExternalStore, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { CalendarDays, Clock, Gift, Star, Store, type LucideIcon } from "lucide-react";
import { useResetHour } from "@/app/components/server/server-store";
import { Icon } from "@/app/components/shell/icons";
import { IconTile } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import type { Banner } from "@/lib/banners";
import { countdown, secondsUntilReset } from "@/lib/daily-reset";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { MARKET_PATH, headlinePrice, marketItemHref } from "@/lib/market-board";
import { useVisitorClock } from "./clock";
import { useMarketToday } from "./market-data";
import { useLiveBanners, useTimeLeft } from "./OngoingBanners";
import { usePhoneLayout } from "./phone-layout";
import { birthdayDate, birthdayOutlook, type TodayNeighbor } from "./today";


function TodayLine({
  href,
  external,
  mark,
  label,
  value,
  aside,
}: {
  href: string;
  external?: boolean;
  mark: ReactNode;
  label: string;
  value: ReactNode;
  aside?: ReactNode;
}) {
  const body = (
    <>
      <span className="flex size-8 flex-none items-center justify-center">{mark}</span>
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block truncate text-fine font-bold text-muted">{label}</span>
        <span className="line-clamp-1 font-display text-lead font-semibold break-words group-hover/line:underline">
          {value}
        </span>
              </span>
      {aside && (
        <span className="max-w-[40%] flex-none text-right text-fine leading-tight font-bold text-muted tabular-nums">
          {aside}
        </span>
      )}
      <Icon name="chevron" className="size-4 flex-none text-muted" />
    </>
  );
  const look = "group/line flex h-14 items-center gap-3 py-1.5 text-ink no-underline";
  return (
    <li className="min-w-0">
      {external ? (
        <a href={href} target="_blank" rel="noopener nofollow" className={look}>
          {body}
        </a>
      ) : (
        <Link href={href} className={look}>
          {body}
        </Link>
      )}
    </li>
  );
}

function LineMark({ icon: Glyph }: { icon: LucideIcon }) {
  return <Glyph aria-hidden className="size-6 flex-none text-lantern-text" strokeWidth={1.75} />;
}

function subscribeSecond(onChange: () => void): () => void {
  const timer = window.setInterval(onChange, 1000);
  return () => window.clearInterval(timer);
}

const currentSecond = () => Math.floor(Date.now() / 1000);
const serverNull = () => null;

export function ResetLine() {
  const hs = useTranslations("home");
  const second = useSyncExternalStore(subscribeSecond, currentSecond, serverNull);
  const resetHour = useResetHour();
  return (
    <TodayLine
      href="/calendar#coming-up"
      mark={<LineMark icon={Clock} />}
      label={hs("resetTitle")}
      value={
        <span role="timer" aria-label={hs("resetIn")} className="tabular-nums">
          {second === null ? "--:--:--" : countdown(secondsUntilReset(second * 1000, resetHour))}
        </span>
      }
    />
  );
}

export function BirthdayLine({ neighbors }: { neighbors: TodayNeighbor[] }) {
  const hs = useTranslations("home");
  const hi = useTranslations("homeIntro");
  const format = useSiteFormatter();
  const today = useVisitorClock();
  const next = useMemo(
    () => (today ? (birthdayOutlook(neighbors, today, 366).soon[0] ?? null) : undefined),
    [neighbors, today],
  );
  if (next === null) return null;
  const when =
    next === undefined
      ? hi("birthdayLine")
      : next.days === 0
        ? hs("birthdayToday")
        : next.days === 1
          ? hs("birthdayTomorrow")
          : format.dateTime(birthdayDate(next.neighbor.birthday), {
              month: "short",
              day: "numeric",
              timeZone: "UTC",
            });
  return (
    <TodayLine
      href={next ? entityHref({ kind: "neighbor", slug: next.neighbor.slug }) : "/calendar"}
      mark={
        next ? (
          <IconTile entity={next.neighbor.art} size="xs" className="size-8" />
        ) : (
          <LineMark icon={CalendarDays} />
        )
      }
      label={hs("birthdayTitle")}
      value={next ? next.neighbor.name : hi("birthdayLine")}
      aside={next ? when : undefined}
    />
  );
}

export function BannerLine({ banners, href }: { banners: Banner[]; href: string }) {
  const hs = useTranslations("home");
  const hi = useTranslations("homeIntro");
  const running = useLiveBanners(banners);
  const timeLeft = useTimeLeft();
  const first = running?.[0];
  if (running !== null && !first) return null;
  return (
    <TodayLine
      href={first?.banner.href ?? href}
      mark={<LineMark icon={Star} />}
      label={hs("bannersTitle")}
      value={first ? first.banner.name : hi("bannersLine")}
      aside={
        first ? (
          <>
            {timeLeft(first.hours)}
            {running.length > 1 && <span className="block">+{running.length - 1}</span>}
          </>
        ) : undefined
      }
    />
  );
}

export function CodesLine({ codes, href }: { codes: string[]; href: string }) {
  const hs = useTranslations("home");
  const newest = codes[0];
  if (!newest) return null;
  return (
    <TodayLine
      href={href}
      mark={<LineMark icon={Gift} />}
      label={hs("codesTitle")}
      value={<span className="font-mono text-base tracking-wide">{newest}</span>}
      aside={hs("codesCount", { count: codes.length })}
    />
  );
}

export function MarketLine() {
  const hs = useTranslations("home");
  const hi = useTranslations("homeIntro");
  const mt = useTranslations("marketBoard");
  const pt = useTranslations("profit");
  const format = useSiteFormatter();
  const locale = useLocale() as Locale;
  const phone = usePhoneLayout();
  const { server, status, data } = useMarketToday(phone);
  const crop = data?.crops[0];
  const price = crop ? headlinePrice(crop) : null;
  return (
    <TodayLine
      href={crop ? marketItemHref("crops", crop.id, server) : MARKET_PATH}
      mark={<LineMark icon={Store} />}
      label={hs("marketTitle")}
      value={
        crop
          ? localize(crop.name, locale)
          : status === "loading"
            ? hi("marketLine")
            : status === "unreachable"
              ? mt("board.unreachable")
              : hs("marketNone")
      }
      aside={price === null ? undefined : pt("amount", { amount: format.number(price), currency: pt("dough") })}
    />
  );
}
