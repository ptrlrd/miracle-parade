import { isLocale } from "@/i18n/locales";

const INTERNAL_PAGE = /^(?:\/[a-z]{3})?\/(?:not-found(?:\/similar)?|unavailable)\/?$/;
const MAX_PATH = 300;

export function isInternalPage(pathname: string): boolean {
  return INTERNAL_PAGE.test(pathname);
}

export function sameSitePath(actual: string): string | null {
  if (!actual.startsWith("/") || actual.startsWith("//") || actual.length > MAX_PATH) return null;
  if (/[\\\u0000-\u001f\u007f]/.test(actual) || isInternalPage(actual)) return null;
  return actual;
}

export function withoutLocale(path: string): string {
  const first = path.split("/")[1];
  return isLocale(first) ? path.slice(first.length + 1) || "/" : path;
}

const LANGUAGE_ROOT = /^(?:\/(?:[a-z]{3})?)$/;

function standsInForMissing(pathname: string): boolean {
  return isInternalPage(pathname) || LANGUAGE_ROOT.test(pathname);
}

export function switcherPath(pathname: string, actual: string): string {
  const safe = sameSitePath(actual);
  if (!standsInForMissing(pathname)) return pathname;
  if (safe) return withoutLocale(safe);
  return isInternalPage(pathname) ? "/" : pathname;
}

export function signInPath(pathname: string, actual: string): string {
  const safe = sameSitePath(actual);
  if (!standsInForMissing(pathname)) return pathname;
  if (safe) return safe;
  if (!isInternalPage(pathname)) return pathname;
  const first = pathname.split("/")[1];
  return isLocale(first) && first !== "eng" ? `/${first}` : "/";
}
