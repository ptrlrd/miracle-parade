import { createFormatter } from "next-intl";
import { HTML_LANG, type Locale } from "./locales";

export type SiteFormatter = ReturnType<typeof createFormatter>;

const formatters = new Map<Locale, SiteFormatter>();

export function formatterFor(locale: Locale): SiteFormatter {
  let formatter = formatters.get(locale);
  if (!formatter) {
    formatter = createFormatter({ locale: HTML_LANG[locale] as Locale, timeZone: "UTC" });
    formatters.set(locale, formatter);
  }
  return formatter;
}
