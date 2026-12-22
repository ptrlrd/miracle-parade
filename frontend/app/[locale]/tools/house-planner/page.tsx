import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import { HousePlanner } from "@/app/components/tools/HousePlanner";
import type { Locale } from "@/i18n/locales";
import { getHouseNames, getPlannerPieces } from "@/lib/planner-furniture";
import { pageMetadata } from "@/lib/seo";
import { SharePage } from "@/app/components/share/SharePage";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("planner");
  return pageMetadata("/tools/house-planner", {
    title: t("pageTitle"),
    description: t("lead"),
  });
}

async function HousePlannerPage() {
  const [locale, t] = await Promise.all([getLocale() as Promise<Locale>, getTranslations()]);
  const [pieces, houseNames] = await Promise.all([getPlannerPieces(locale), getHouseNames(locale)]);

  return (
    <>
      <PageData
        href="/tools/house-planner"
        titleKey="planner.pageTitle"
        descriptionKey="planner.lead"
        kind="WebApplication"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <PageBand
        crumb={{ href: "/tools", label: t("nav.tools") }}
        title={t("planner.title")}
        lead={t("planner.lead")}
        actions={<SharePage title={t("planner.title")} />}
      />
      <PageBody>
        <HousePlanner pieces={pieces} houseNames={houseNames} />
      </PageBody>
    </>
  );
}

export default withMessages(["detail", "planner", "voyage"], HousePlannerPage);
