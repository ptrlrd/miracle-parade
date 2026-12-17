import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import SearchTrigger from "@/app/components/search/SearchTrigger";
import { KookooBig } from "@/app/components/shell/Kookoo";
import { buttonClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";

const WAYS_OUT = [
  { href: "/guides", key: "nav.guides" },
  { href: "/guides/redeem-codes", key: "shell.footerCodes" },
  { href: "/event-center", key: "nav.calendar" },
  { href: "/data", key: "nav.data" },
] as const;

export function NotFoundView({ back }: { back?: ReactNode }) {
  const t = useTranslations("notFound");
  const site = useTranslations();
  return (
    <div className="container-page pt-5 sm:pt-8">
      <div className="sheet flex flex-col items-start gap-5 p-5 sm:flex-row sm:items-center sm:gap-9 sm:p-10">
        <div aria-hidden className="drawn-tile drawn-tile-lilac w-44 shrink-0 rounded-[1.75rem] px-3 pt-4 pb-2 sm:w-60">
          <KookooBig className="h-auto w-full text-[var(--art-line)] [--kookoo-fill:var(--art-paper)]" />
        </div>
        <div className="flex max-w-[52ch] flex-col items-start gap-3.5">
          <h1>{t("title")}</h1>
          <p className="text-lead">{t("body")}</p>
          {back}
          <div className="flex w-full flex-col gap-2.5 sm:flex-row sm:items-center">
            <SearchTrigger variant="bar" className="flex w-full ring-2 ring-line sm:w-72" />
            <Link href="/" className={buttonClasses({ variant: back ? "secondary" : "primary" })}>
              {t("home")}
            </Link>
          </div>
          <nav aria-label={t("waysOut")} className="mt-1 w-full">
            <p className="text-small font-bold text-muted">{t("waysOut")}</p>
            <ul className="mt-1 flex flex-wrap gap-x-4">
              {WAYS_OUT.map((way) => (
                <li key={way.key}>
                  <Link href={way.href} className="link inline-flex min-h-11 items-center">
                    {site(way.key)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>
    </div>
  );
}
