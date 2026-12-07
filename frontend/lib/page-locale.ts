import { locale as rootLocale } from "next/root-params";
import { isLocale } from "@/i18n/locales";
import { setPageLocaleSource } from "@/lib/backend";

setPageLocaleSource(async () => {
  try {
    const requested = await rootLocale();
    return isLocale(requested) ? requested : null;
  } catch {
    return null;
  }
});
