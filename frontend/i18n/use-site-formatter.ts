import { useLocale } from "next-intl";
import { formatterFor } from "./format";
import type { Locale } from "./locales";

export function useSiteFormatter() {
  return formatterFor(useLocale() as Locale);
}
