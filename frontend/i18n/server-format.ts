import { getLocale } from "next-intl/server";
import { formatterFor } from "./format";
import type { Locale } from "./locales";

export async function getSiteFormatter() {
  return formatterFor((await getLocale()) as Locale);
}
