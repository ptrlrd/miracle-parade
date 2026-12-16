import type { Locale } from "@/i18n/locales";

export const INDEXED_LOCALES: readonly Locale[] = ["eng", "rus", "tha", "kor", "vie", "cht", "jpn"];

export const UNINDEXED_SECTIONS: readonly string[] = [
  "clothing",
  "items",
  "furniture-sets",
  "outfit-sets",
  "news",
];

export const UNINDEXED_ROBOTS = { index: false, follow: true } as const;

export function isIndexedPath(path: string): boolean {
  const parts = path.split(/[?#]/)[0].split("/").filter(Boolean);
  return !(parts.length >= 2 && UNINDEXED_SECTIONS.includes(parts[0]));
}

export function isIndexedLocale(locale: string): boolean {
  return (INDEXED_LOCALES as readonly string[]).includes(locale);
}

export function robotsFor(path: string, locale?: Locale): typeof UNINDEXED_ROBOTS | undefined {
  if (locale && !isIndexedLocale(locale)) return UNINDEXED_ROBOTS;
  return isIndexedPath(path) ? undefined : UNINDEXED_ROBOTS;
}
