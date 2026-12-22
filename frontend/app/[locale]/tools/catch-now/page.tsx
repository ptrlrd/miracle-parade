import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import { CatchNow } from "@/app/components/tools/CatchNow";
import type { Locale } from "@/i18n/locales";
import { pageMetadata } from "@/lib/seo";
import { getTodayEntries } from "@/lib/today-entries";
import { SharePage } from "@/app/components/share/SharePage";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("catch");
  return pageMetadata("/tools/catch-now", { title: t("pageTitle"), description: t("lead") });
}

async function CatchNowPage() {
  const [locale, t] = await Promise.all([getLocale() as Promise<Locale>, getTranslations()]);
  const entries = await getTodayEntries(locale);

  return (
    <>
      <PageData
        href="/tools/catch-now"
        titleKey="catch.pageTitle"
        descriptionKey="catch.lead"
        kind="WebApplication"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <PageBand
        crumb={{ href: "/tools", label: t("nav.tools") }}
        title={t("catch.title")}
        lead={t("catch.lead")}
        actions={<SharePage title={t("catch.title")} />}
      />
      <PageBody>
        <CatchNow entries={entries} />
      </PageBody>
    </>
  );
}

export default withMessages(["browse", "catch", "home"], CatchNowPage);
