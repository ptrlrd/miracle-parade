import { DEFAULT_LOCALE, type Locale } from "@/i18n/locales";
import type { Localized } from "@/types/game-data";

export function localize(text: Localized | undefined | null, locale: Locale): string {
  if (!text) return "";
  return text[locale] ?? text[DEFAULT_LOCALE] ?? Object.values(text)[0] ?? "";
}

export function hasTranslation(text: Localized | undefined | null, locale: Locale): boolean {
  return Boolean(text && text[locale]);
}
