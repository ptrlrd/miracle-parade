import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import { CatchRecords } from "@/app/components/tools/CatchRecords";
import type { Locale } from "@/i18n/locales";
import { listEntities } from "@/lib/api";
import type { RecordCreature } from "@/lib/catch-records";
import { firstRecords } from "@/lib/first-pages";
import { localize } from "@/lib/localize";
import { artSource } from "@/lib/placeholder-art";
import { pageMetadata } from "@/lib/seo";
import { SharePage } from "@/app/components/share/SharePage";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("catchRecords");
  return pageMetadata("/tools/catch-records", { title: t("pageTitle"), description: t("lead") });
}

async function CatchRecordsPage() {
  const [locale, t] = await Promise.all([getLocale() as Promise<Locale>, getTranslations()]);
  const [critters, first] = await Promise.all([listEntities("critter"), firstRecords(locale)]);
  const creatures: RecordCreature[] = critters.map((critter) => ({
    id: critter.id,
    slug: critter.slug,
    name: localize(critter.name, locale),
    english: localize(critter.name, "eng"),
    category: critter.category,
    art: artSource(critter),
  }));

  return (
    <>
      <PageData
        href="/tools/catch-records"
        titleKey="catchRecords.pageTitle"
        descriptionKey="catchRecords.lead"
        kind="WebApplication"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <PageBand
        crumb={{ href: "/tools", label: t("nav.tools") }}
        title={t("catchRecords.title")}
        lead={t("catchRecords.lead")}
        actions={<SharePage title={t("catchRecords.title")} />}
      />
      <PageBody>
        <CatchRecords creatures={creatures} first={first} />
      </PageBody>
    </>
  );
}

export default withMessages(["catchRecords"], CatchRecordsPage);
