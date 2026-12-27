import { useLocale } from "next-intl";
import { HTML_LANG, type Locale } from "@/i18n/locales";

const MOMENT = { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" } as const;

export function localMoment(locale: Locale, instant: string | null): string {
  return instant ? new Intl.DateTimeFormat(HTML_LANG[locale], MOMENT).format(new Date(instant)) : "";
}

export function useLocalMoment(): (instant: string | null) => string {
  const locale = useLocale() as Locale;
  return (instant) => localMoment(locale, instant);
}
