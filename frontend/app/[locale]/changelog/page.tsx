import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { History } from "lucide-react";
import ChangeList from "@/app/components/shell/ChangeList";
import SiteChangeList from "@/app/components/shell/SiteChangeList";
import { LeafHeading, SectionMark } from "@/app/components/ui";
import { listSiteChanges, listUpdates } from "@/lib/api";
import { pageMetadata } from "@/lib/seo";
import { PageData } from "@/app/components/server/PageData";

const LATEST = 50;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return pageMetadata("/changelog", { title: t("nav.changelog"), description: t("changes.lead") });
}

export default async function ChangelogPage() {
  const [t, changes, updates] = await Promise.all([
    getTranslations(),
    listSiteChanges(),
    listUpdates({ limit: LATEST }),
  ]);
  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/changelog"
        titleKey="nav.changelog"
        descriptionKey="changes.lead"
        kind="WebPage"
      />
      <div className="sheet section-starsea flex flex-col gap-6 p-3.5 sm:p-[1.625rem]">
        <header>
          <div className="flex items-center gap-2.5">
            <SectionMark tone="starsea" icon={History} className="size-8 sm:size-9" />
            <h1>{t("nav.changelog")}</h1>
          </div>
          <p className="mt-2 max-w-[68ch] text-small sm:text-base">{t("changes.lead")}</p>
        </header>
        <section aria-labelledby="site-changes" className="max-w-[80ch]">
          <LeafHeading id="site-changes" title={t("changes.siteTitle")} tone="starsea" variant="article" />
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
      </div>
    </div>
  );
}
