import type { Metadata } from "next";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { getLocale, getTranslations } from "next-intl/server";
import ChangeList from "@/app/components/shell/ChangeList";
import SiteChangeList from "@/app/components/shell/SiteChangeList";
import { LeafHeading } from "@/app/components/ui";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { listSiteChanges, listUpdates } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";
import { PageData } from "@/app/components/server/PageData";

const LATEST = 50;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return pageMetadata("/changelog", { title: t("nav.changelog"), description: t("changes.lead") });
}

export default async function ChangelogPage() {
  const [locale, t, changes, updates] = await Promise.all([
    getLocale(),
    getTranslations(),
    listSiteChanges(),
    listUpdates({ limit: LATEST }),
  ]);
  return (
    <>
      <PageData
        href="/changelog"
        titleKey="nav.changelog"
        descriptionKey="changes.lead"
        kind="WebPage"
      />
      <PageBand tone="section-starsea" title={t("nav.changelog")} lead={t("changes.lead")} />
      <PageBody>
        <section aria-labelledby="site-changes" className="max-w-[80ch]">
          <LeafHeading id="site-changes" title={t("changes.siteTitle")} tone="starsea" variant="article" />
          {locale !== DEFAULT_LOCALE && changes.length > 0 && (
            <p className="mb-2 text-small text-muted">{t("changes.englishOnly")}</p>
          )}
          {changes.length > 0 ? (
            <SiteChangeList changes={changes} />
          ) : (
            <p className="text-muted">{t("home.updatesEmpty")}</p>
          )}
        </section>
        {updates.length > 0 && (
          <section aria-labelledby="entry-changes" className="max-w-[80ch]">
            <LeafHeading id="entry-changes" title={t("changes.entriesTitle")} variant="article" />
            <ChangeList updates={updates} />
          </section>
        )}
      </PageBody>
    </>
  );
}
