"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { SiteFormatter } from "@/i18n/format";
import { formatterFor } from "@/i18n/format";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { TIMED_WORDS, type TimedWord } from "@/lib/planet-scan";

const TranslatedWords = createContext<readonly TimedWord[]>(TIMED_WORDS);

export function ScanWords({ translated, children }: { translated: readonly TimedWord[]; children: ReactNode }) {
  return <TranslatedWords.Provider value={translated}>{children}</TranslatedWords.Provider>;
}

export function relativeAge(format: SiteFormatter, moment: string, now: number | null): string {
  return now === null ? "" : format.relativeTime(Math.min(Date.parse(moment), now), now);
}

export function clockTime(format: SiteFormatter, moment: string): string {
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
  return format.dateTime(new Date(moment), { hour: "numeric", minute: "2-digit", timeZone });
}

export function useTimedWords(): {
  isTranslated: (word: TimedWord) => boolean;
  formatFor: (word: TimedWord) => SiteFormatter;
} {
  const translated = useContext(TranslatedWords);
  const local = useSiteFormatter();
  const isTranslated = (word: TimedWord) => translated.includes(word);
  return { isTranslated, formatFor: (word) => (isTranslated(word) ? local : formatterFor(DEFAULT_LOCALE)) };
}
