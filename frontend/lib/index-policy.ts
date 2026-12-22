import type { Locale } from "@/i18n/locales";

export const INDEXED_LOCALES: readonly Locale[] = ["eng"];

export const UNINDEXED_SECTIONS: readonly string[] = [
  "clothing",
  "items",
  "furniture-sets",
  "outfit-sets",
];

export const UNINDEXED_ROBOTS = { index: false, follow: true } as const;

export const UNINDEXED_HEADER = "noindex, follow";

export const GOOGLE_ONLY_ROBOTS = { googleBot: { index: false, follow: true } } as const;

export function isIndexedPath(path: string): boolean {
  const parts = path.split(/[?#]/)[0].split("/").filter(Boolean);
  return !(parts.length >= 2 && UNINDEXED_SECTIONS.includes(parts[0]));
}

export function hasOurTake(item: { take?: Record<string, string> | null }): boolean {
  return Boolean(item.take?.eng?.trim());
}

export function newsRobots(
  href: string,
  locale: Locale,
  hasTake: boolean,
): ReturnType<typeof robotsFor> {
  return hasTake ? robotsFor(href, locale) : UNINDEXED_ROBOTS;
}

export function isIndexedLocale(locale: string): boolean {
  return (INDEXED_LOCALES as readonly string[]).includes(locale);
}

export function robotsFor(
  path: string,
  locale?: Locale,
): typeof UNINDEXED_ROBOTS | typeof GOOGLE_ONLY_ROBOTS | undefined {
  if (!isIndexedPath(path)) return UNINDEXED_ROBOTS;
  if (locale && !isIndexedLocale(locale)) return GOOGLE_ONLY_ROBOTS;
  return undefined;
}
