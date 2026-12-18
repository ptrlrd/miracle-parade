import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import { CatchRecords } from "@/app/components/tools/CatchRecords";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { listEntities } from "@/lib/api";
import type { RecordCreature } from "@/lib/catch-records";
import { localize } from "@/lib/localize";
import { artSource } from "@/lib/placeholder-art";
import { pageMetadata } from "@/lib/seo";
import { TitleMark } from "@/app/components/icons/ArtMark";
import { SharePage } from "@/app/components/share/SharePage";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("catchRecords");
  return pageMetadata("/tools/catch-records", { title: t("pageTitle"), description: t("lead") });
}

async function CatchRecordsPage() {
  const [locale, t] = await Promise.all([getLocale() as Promise<Locale>, getTranslations()]);
  const critters = await listEntities("critter");
  const creatures: RecordCreature[] = critters.map((critter) => ({
    id: critter.id,
    slug: critter.slug,
    name: localize(critter.name, locale),
    english: localize(critter.name, "eng"),
    category: critter.category,
    art: artSource(critter),
  }));

  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/tools/catch-records"
        titleKey="catchRecords.pageTitle"
        descriptionKey="catchRecords.lead"
        kind="WebApplication"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <div className="sheet section-gallery flex flex-col gap-4 p-3.5 sm:gap-5 sm:p-[1.625rem]">
        <header>
          <p className="text-fine">
            <Link href="/tools" className="link">
              {t("nav.tools")}
            </Link>
          </p>
          <div className="mt-1 flex items-center gap-2.5">
            <TitleMark name="trophy" />
            <h1 className="min-w-0">{t("catchRecords.title")}</h1>
            <SharePage title={t("catchRecords.title")} className="ms-auto shrink-0" />
          </div>
          <p className="mt-2 max-w-measure text-small sm:text-base">{t("catchRecords.lead")}</p>
        </header>
        <CatchRecords creatures={creatures} />
      </div>
    </div>
  );
}

export default withMessages(["catchRecords"], CatchRecordsPage);
