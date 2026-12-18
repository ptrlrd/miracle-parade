import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DailyTracker } from "@/app/components/daily/DailyTracker";
import { Link } from "@/i18n/navigation";
import { pageMetadata } from "@/lib/seo";
import { PageData } from "@/app/components/server/PageData";
import { TitleMark } from "@/app/components/icons/ArtMark";
import { SharePage } from "@/app/components/share/SharePage";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("daily");
  return pageMetadata("/dailies", { title: t("pageTitle"), description: t("lead") });
}

async function DailiesPage() {
  const t = await getTranslations();
  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/dailies"
        titleKey="daily.pageTitle"
        descriptionKey="daily.lead"
        kind="WebApplication"
      />
      <div className="sheet section-starsea flex flex-col gap-6 p-3.5 sm:p-[1.625rem]">
        <header>
          <p className="text-fine">
            <Link href="/tools" className="link">
              {t("nav.tools")}
            </Link>
          </p>
          <div className="mt-1 flex items-center gap-2.5">
            <TitleMark name="checklist" />
            <h1 className="min-w-0">{t("daily.title")}</h1>
            <SharePage title={t("daily.title")} className="ms-auto shrink-0" />
          </div>
          <p className="mt-2 max-w-measure text-small sm:text-base">{t("daily.lead")}</p>
        </header>
        <DailyTracker />
      </div>
    </div>
  );
}

export default withMessages(["daily"], DailiesPage);
