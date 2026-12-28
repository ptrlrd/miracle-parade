import type { ReactNode } from "react";
import { useLocale } from "next-intl";
import { HTML_LANG, type Locale } from "@/i18n/locales";

export function Spoken({ locale, children }: { locale: Locale; children: ReactNode }) {
  return useLocale() === locale ? <>{children}</> : <span lang={HTML_LANG[locale]} className="[font-family:inherit]">{children}</span>;
}
