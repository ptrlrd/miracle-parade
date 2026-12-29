import { isLocale, type Locale } from "@/i18n/locales";
import { currentPath } from "@/lib/moved-routes";
import { SITE_URL } from "@/lib/site";

export const CARD_PATH = "/og";
export const CARD_WIDTH = 1200;
export const CARD_HEIGHT = 630;
export const CARD_VERSION = "4";
const EXTENSIONS = { ".jpg": "jpeg", ".png": "png" } as const;
const SHARED_EXTENSION = ".jpg";

export type CardImageFormat = (typeof EXTENSIONS)[keyof typeof EXTENSIONS];

export interface CardTarget {
  locale: Locale;
  href: string;
  format: CardImageFormat;
}

export function shareCardPath(locale: Locale, href: string): string {
  const path = href === "/" ? "" : href.replace(/\/+$/, "");
  const encoded = path
    .split("/")
    .map((part) => encodeURIComponent(decodeSafely(part)))
    .join("/");
  return `${CARD_PATH}/${locale}${encoded}${SHARED_EXTENSION}`;
}

export function shareCardUrl(locale: Locale, href: string): string {
  return `${SITE_URL}${shareCardPath(locale, href)}?v=${CARD_VERSION}`;
}

export function readCardPath(segments: readonly string[]): CardTarget | null {
  if (segments.length === 0) return null;
  const parts = segments.map(decodeSafely);
  const last = parts[parts.length - 1];
  const extension = (Object.keys(EXTENSIONS) as (keyof typeof EXTENSIONS)[]).find((each) => last.endsWith(each));
  if (!extension) return null;
  parts[parts.length - 1] = last.slice(0, -extension.length);
  const [locale, ...rest] = parts;
  if (!isLocale(locale) || rest.some((part) => part === "" || part.includes("/"))) return null;
  return {
    locale,
    href: rest.length === 0 ? "/" : currentPath(`/${rest.join("/")}`),
    format: EXTENSIONS[extension],
  };
}

function decodeSafely(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
