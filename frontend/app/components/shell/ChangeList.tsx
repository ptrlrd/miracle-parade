import { useLocale, useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { Status } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/locales";
import type { UpdateWithEntity } from "@/lib/api";
import { entityHref } from "@/lib/entity-links";
import { hasTranslation, localize } from "@/lib/localize";

export default function ChangeList({
  updates,
  translatedOnly = false,
}: {
  updates: UpdateWithEntity[];
  translatedOnly?: boolean;
}) {
  const t = useTranslations();
  const s = useTranslations("shell");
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
      {updates.map((update) => (
        <li
          key={update.id}
          className="flex items-baseline gap-2.5 border-b-2 border-dashed border-line py-2 last:border-b-0"
        >
          <time dateTime={update.date} className="min-w-12 shrink-0 text-micro whitespace-nowrap text-muted">
            {day(update.date)}
          </time>
          <span className="min-w-0 flex-1">
            <Link href={entityHref(update.target)} className="link">
              {localize(update.target.name, locale)}
            </Link>{" "}
            {translatedOnly && !hasTranslation(update.summary, locale as Locale) ? null : (
              <>
                <span lang={hasTranslation(update.summary, locale as Locale) ? undefined : "en"}>
                  {localize(update.summary, locale)}
                </span>{" "}
              </>
            )}
            {update.patch && (
              <span className="text-micro whitespace-nowrap text-muted">
                {s("changePatch", { patch: update.patch })}
              </span>
            )}
          </span>
          <Status kind={update.change} className="shrink-0">
            {t(`changeType.${update.change}`)}
          </Status>
        </li>
      ))}
    </ul>
  );
}
