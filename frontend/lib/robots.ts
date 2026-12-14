import { DEFAULT_LOCALE, LOCALES } from "@/i18n/locales";

const PRIVATE_PATHS = ["/api/", "/account", "/contribute", "/dev/", "/tools/questions/"];

export function disallowedPaths(): string[] {
  const prefixes = ["", ...LOCALES.filter((locale) => locale !== DEFAULT_LOCALE).map((locale) => `/${locale}`)];
  return prefixes.flatMap((prefix) =>
    PRIVATE_PATHS.filter((path) => !(prefix && path === "/api/")).map((path) => `${prefix}${path}`),
  );
}
