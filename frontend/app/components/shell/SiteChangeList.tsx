import { useLocale } from "next-intl";
import { ChevronRight } from "lucide-react";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { Link } from "@/i18n/navigation";
import type { SiteChange } from "@/lib/api";
import type { Locale } from "@/i18n/locales";
import { hasTranslation, localize } from "@/lib/localize";

function byDay(changes: SiteChange[]): { date: string; changes: SiteChange[] }[] {
  const days: { date: string; changes: SiteChange[] }[] = [];
  for (const change of changes) {
    const last = days.at(-1);
    if (last && last.date === change.date) last.changes.push(change);
    else days.push({ date: change.date, changes: [change] });
  }
  return days;
}

export default function SiteChangeList({
  changes,
  clamp,
}: {
  changes: SiteChange[];
  clamp?: boolean;
}) {
  const locale = useLocale() as Locale;
  const format = useSiteFormatter();
  const day = (date: string) =>
    format.dateTime(new Date(`${date}T00:00:00Z`), {
      month: clamp ? "short" : "long",
      day: "numeric",
      timeZone: "UTC",
    });
  return (
    <ul className="flex flex-col gap-3 text-small">
      {byDay(changes).map((group) => (
        <li key={group.date}>
          <time dateTime={group.date} className="block text-fine font-extrabold text-muted">
            {day(group.date)}
          </time>
          <ul>
            {group.changes.map((change, index) => {
              const title = localize(change.title, locale);
              const lang = hasTranslation(change.title, locale) ? undefined : "en";
              const text = <span className={clamp ? "line-clamp-2" : undefined}>{title}</span>;
              return (
                <li key={`${change.date}-${index}`} className="border-b-2 border-dashed border-line last:border-b-0">
                  {change.href ? (
                    <Link
                      href={change.href}
                      lang={lang}
                      className="group flex min-h-11 items-start gap-2 py-2 text-ink hover:text-ink"
                    >
                      <span className="min-w-0 flex-1 group-hover:underline">{text}</span>
                      <ChevronRight
                        aria-hidden
                        className="link mt-0.5 size-4 flex-none transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
                        strokeWidth={2.8}
                      />
                    </Link>
                  ) : (
                    <p lang={lang} className="py-2">
                      {text}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </li>
      ))}
    </ul>
  );
}
