import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { pageHref, pageWindow } from "@/lib/browse-listing";
import { cn } from "@/lib/cn";

const LINK = "inline-flex min-h-11 min-w-11 items-center justify-center rounded-ctl px-2.5 font-extrabold tabular-nums";

export async function BrowsePager({ segment, current, pages }: { segment: string; current: number; pages: number }) {
  if (pages < 2) return null;
  const t = await getTranslations("browse.paging");
  return (
    <nav aria-label={t("label")} className="flex flex-wrap items-center justify-center gap-1 pt-2 text-small">
      {current > 1 && (
        <Link href={pageHref(segment, current - 1)} rel="prev" className={cn(LINK, "link")}>
          {t("previous")}
        </Link>
      )}
      {pageWindow(current, pages).map((page, at) =>
        page === null ? (
          <span key={`gap-${at}`} aria-hidden className="px-1 text-muted">
            …
          </span>
        ) : page === current ? (
          <span key={page} aria-current="page" className={cn(LINK, "bg-panel")}>
            {page}
          </span>
        ) : (
          <Link key={page} href={pageHref(segment, page)} aria-label={t("goTo", { page })} className={cn(LINK, "link")}>
            {page}
          </Link>
        ),
      )}
      {current < pages && (
        <Link href={pageHref(segment, current + 1)} rel="next" className={cn(LINK, "link")}>
          {t("next")}
        </Link>
      )}
    </nav>
  );
}
