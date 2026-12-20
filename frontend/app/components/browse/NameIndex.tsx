import { DEFAULT_LOCALE, type Locale } from "@/i18n/locales";
import { nameIndexHtml } from "./name-index";
import type { BrowseCard } from "./types";

export function NameIndex({
  title,
  locale,
  items,
}: {
  title: string;
  locale: Locale;
  items: readonly Pick<BrowseCard, "href" | "name">[];
}) {
  if (items.length === 0) return null;
  const prefix = locale === DEFAULT_LOCALE ? "" : `/${locale}`;
  return (
    <details className="container-page mt-4 pb-6">
      <summary className="flex min-h-11 cursor-pointer items-center font-extrabold">{title}</summary>
      <div
        className="mt-3 columns-2 gap-x-6 text-small sm:columns-3 lg:columns-4 [&>a]:link [&>a]:block [&>a]:break-inside-avoid [&>a]:py-2.5 sm:[&>a]:py-0.5"
        dangerouslySetInnerHTML={{ __html: nameIndexHtml(items, prefix) }}
      />
    </details>
  );
}
