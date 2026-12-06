export const LOCALES = ["eng", "jpn"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "eng";

export const HTML_LANG: Record<Locale, string> = { eng: "en", jpn: "ja" };

export const LOCALE_NAMES: Record<Locale, string> = {
  eng: "English",
  jpn: "日本語",
};

export function isLocale(value: unknown): value is Locale {
  return (LOCALES as readonly unknown[]).includes(value);
}
