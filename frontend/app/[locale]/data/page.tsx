import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Table2 } from "lucide-react";
import { SectionMark } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { listDataTables } from "@/lib/data-tables";
import { localize } from "@/lib/localize";
import { pageMetadata } from "@/lib/seo";
import { PageData } from "@/app/components/server/PageData";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return pageMetadata("/data", { title: t("nav.data"), description: t("data.lead") });
}

export default async function DataIndexPage() {
  const [locale, t, tables] = await Promise.all([
    getLocale() as Promise<Locale>,
    getTranslations(),
    listDataTables(),
  ]);
  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/data"
        titleKey="nav.data"
        descriptionKey="data.lead"
        kind="CollectionPage"
      />
      <div className="sheet section-starsea p-3.5 sm:p-[1.625rem]">
        <div className="flex items-center gap-2.5">
          <SectionMark tone="starsea" icon={Table2} className="size-8 sm:size-9" />
          <h1>{t("nav.data")}</h1>
        </div>
        <p className="mt-2 max-w-[68ch] text-small sm:text-base">{t("data.lead")}</p>
        {tables.length === 0 ? (
          <p className="mt-5 text-muted">{t("data.empty")}</p>
        ) : (
          <ul className="mt-5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {tables.map((table) => (
              <li key={table.key}>
                <Link
                  href={`/data/${table.key}`}
                  className="panel block h-full transition-transform duration-150 hover:-translate-y-0.5"
                >
                  <span className="font-display text-subhead font-extrabold text-ink">
                    {localize(table.title, locale)}
                  </span>
                  <span className="mt-1 block text-fine text-muted">
                    {t("data.rows", { count: table.rows })}
                  </span>
                  <span className="mt-1.5 block text-small">{localize(table.intro, locale)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
