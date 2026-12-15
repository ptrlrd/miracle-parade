import { useLocale } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { Link } from "@/i18n/navigation";
import type { SiteChange } from "@/lib/api";
import type { Locale } from "@/i18n/locales";
import { hasTranslation, localize } from "@/lib/localize";

export default function SiteChangeList({
  changes,
  clamp,
}: {
  changes: SiteChange[];
  clamp?: boolean;
}) {
  const locale = useLocale();
  const format = useSiteFormatter();
  const day = (date: string) =>
    format.dateTime(new Date(`${date}T00:00:00Z`), {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    });
  return (
    <ul className="text-small">
      {changes.map((change, index) => (
        <li
          key={`${change.date}-${index}`}
          className="flex items-baseline gap-2.5 border-b-2 border-dashed border-line py-2 last:border-b-0"
        >
          <time
            dateTime={change.date}
            className="min-w-12 shrink-0 text-micro whitespace-nowrap text-muted"
          >
            {day(change.date)}
          </time>
          <span
            lang={hasTranslation(change.title, locale as Locale) ? undefined : "en"}
            className={clamp ? "line-clamp-2 min-w-0 flex-1" : "min-w-0 flex-1"}
          >
            {change.href ? (
              <Link href={change.href} className="link">
                {localize(change.title, locale)}
              </Link>
            ) : (
              localize(change.title, locale)
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
