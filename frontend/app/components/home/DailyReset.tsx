"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { ServerPicker } from "@/app/components/server/ServerPicker";
import { useResetHour } from "@/app/components/server/server-store";
import { countdown, nextReset, secondsUntilReset } from "@/lib/daily-reset";

function subscribeSecond(onChange: () => void): () => void {
  const timer = window.setInterval(onChange, 1000);
  return () => window.clearInterval(timer);
}

const currentSecond = () => Math.floor(Date.now() / 1000);
const serverNull = () => null;

export default function DailyReset() {
  const hs = useTranslations("home");
  const hi = useTranslations("homeIntro");
  const locale = useLocale() as Locale;
  const second = useSyncExternalStore(subscribeSecond, currentSecond, serverNull);
  const resetHour = useResetHour();

  if (second === null)
    return (
      <p className="min-h-16 text-fine text-muted">
        {hi.rich("resetPending", {
          link: (chunks: ReactNode) => (
            <Link href="/calendar#coming-up" className="link">
              {chunks}
            </Link>
          ),
        })}
      </p>
    );

  const now = second * 1000;
  const time = new Intl.DateTimeFormat(HTML_LANG[locale], {
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(nextReset(now, resetHour));

  return (
    <div className="min-h-16">
      <p
        role="timer"
        aria-label={hs("resetIn")}
        className="font-display text-title leading-none font-extrabold tabular-nums"
      >
        {countdown(secondsUntilReset(now, resetHour))}
      </p>
      <p className="mt-2 text-fine text-muted">{hs("resetAt", { time })}</p>
      <ServerPicker className="mt-2 flex items-center" />
    </div>
  );
}
