import { useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { DOUGH_ICON } from "@/lib/site";

export function DoughAmount({ amount }: { amount: number }) {
  const format = useSiteFormatter();
  const t = useTranslations("profit");
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap tabular-nums">
      {format.number(amount)}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={DOUGH_ICON} alt="" loading="lazy" decoding="async" className="size-4 flex-none" />
      <span className="sr-only">{t("dough")}</span>
    </span>
  );
}
