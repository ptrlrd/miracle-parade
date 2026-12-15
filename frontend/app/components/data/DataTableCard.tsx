import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import type { DataTableSummary } from "@/lib/data-tables";
import { localize } from "@/lib/localize";

export function DataTableCard({
  table,
  locale,
  rows,
  title,
}: {
  table: DataTableSummary;
  locale: Locale;
  rows: string;
  title?: string;
}) {
  return (
    <Link
      href={`/data/${table.key}`}
      className="panel block h-full transition-transform duration-150 hover:-translate-y-0.5"
    >
      <span className="font-display text-subhead font-extrabold text-ink">
        {title ?? localize(table.title, locale)}
      </span>
      <span className="mt-1 block text-fine text-muted">{rows}</span>
      <span className="mt-1.5 line-clamp-2 text-small">{localize(table.intro, locale)}</span>
    </Link>
  );
}
