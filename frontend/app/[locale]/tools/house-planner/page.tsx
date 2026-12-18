import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import { HousePlanner } from "@/app/components/tools/HousePlanner";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { getHouseNames, getPlannerPieces } from "@/lib/planner-furniture";
import { pageMetadata } from "@/lib/seo";
import { TitleMark } from "@/app/components/icons/ArtMark";
import { SharePage } from "@/app/components/share/SharePage";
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
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/tools/house-planner"
        titleKey="planner.pageTitle"
        descriptionKey="planner.lead"
        kind="WebApplication"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <div className="sheet section-furniture flex flex-col gap-4 p-3.5 sm:gap-5 sm:p-[1.625rem]">
        <header>
          <p className="text-fine">
            <Link href="/tools" className="link">
              {t("nav.tools")}
            </Link>
          </p>
          <div className="mt-1 flex items-center gap-2.5">
            <TitleMark name="cottage" />
            <h1 className="min-w-0">{t("planner.title")}</h1>
            <SharePage title={t("planner.title")} className="ms-auto shrink-0" />
          </div>
          <p className="mt-2 max-w-measure text-small sm:text-base">{t("planner.lead")}</p>
        </header>
        <HousePlanner pieces={pieces} houseNames={houseNames} />
      </div>
    </div>
  );
}

export default withMessages(["detail", "planner", "voyage"], HousePlannerPage);
