import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import type { Guide } from "@/lib/api";
import { localize } from "@/lib/localize";

export function GuideCard({
  guide,
  locale,
  updated,
}: {
  guide: Guide;
  locale: Locale;
  updated: string;
}) {
  return (
    <article className="panel flex h-full flex-col gap-1.5">
      <h3 className="text-subhead">
        <Link href={`/guides/${guide.slug}`} className="link">
          {localize(guide.name, locale)}
        </Link>
      </h3>
      <p className="text-small">{localize(guide.description, locale)}</p>
      <p className="mt-auto pt-1 text-fine text-muted">{updated}</p>
    </article>
  );
}
