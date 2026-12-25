import { useLocale, useTranslations } from "next-intl";
import { formatterFor } from "@/i18n/format";
import type { Locale } from "@/i18n/locales";
import type { SearchResult } from "@/lib/api";

export function SourceLine({ result, className }: { result: SearchResult; className: string }) {
  const t = useTranslations();
  const format = formatterFor(useLocale() as Locale);
  const list = (names: string[]) => format.list(names, { type: "conjunction" });
  const text = result.drops
    ? t("where.dropsLine", { names: list(result.drops) })
    : result.from
      ? t("where.fromLine", { names: list(result.from) })
      : result.fromKinds
        ? t("where.fromLine", { names: t("where.kinds", { count: result.fromKinds }) })
        : null;
  return text ? <span className={className}>{text}</span> : null;
}
