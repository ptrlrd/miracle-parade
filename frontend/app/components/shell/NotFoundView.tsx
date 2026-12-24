import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import SearchTrigger from "@/app/components/search/SearchTrigger";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { buttonClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";

const WAYS_OUT = [
  { href: "/guides", key: "nav.guides" },
  { href: "/redeemable-codes", key: "shell.footerCodes" },
  { href: "/calendar", key: "nav.calendar" },
] as const;

export function NotFoundView({ back, suggestions }: { back?: ReactNode; suggestions?: ReactNode }) {
  const t = useTranslations("notFound");
  const site = useTranslations();
  return (
    <>
      <PageBand title={t("title")} lead={t("body")} />
      <PageBody>
        <div className="flex max-w-[52ch] flex-col items-start gap-3.5">
          {back}
          {suggestions}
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
      </PageBody>
    </>
  );
}
