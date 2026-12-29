import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { DailyFootprints } from "@/app/components/daily/DailyFootprints";
import { DailyTracker } from "@/app/components/daily/DailyTracker";
import { DailyTrackerWithEvents } from "@/app/components/daily/DailyTrackerWithEvents";
import { StarDashLadder } from "@/app/components/daily/StarDashLadder";
import { pageMetadata } from "@/lib/seo";
import { ContentBoundary } from "@/app/components/server/ContentBoundary";
import { PageData } from "@/app/components/server/PageData";
import { SharePage } from "@/app/components/share/SharePage";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("daily");
  return pageMetadata("/dailies", { title: t("pageTitle"), description: t("lead") });
}

async function DailiesPage() {
  const t = await getTranslations();
  return (
    <>
      <PageData
        href="/dailies"
        titleKey="daily.pageTitle"
        descriptionKey="daily.lead"
        kind="WebApplication"
      />
      <PageBand
        tone="section-starsea"
        crumb={{ href: "/tools", label: t("nav.tools") }}
        title={t("daily.title")}
        lead={t("daily.intro")}
        actions={<SharePage title={t("daily.title")} />}
      />
      <PageBody>
        <Suspense fallback={<DailyTracker />}>
          <DailyTrackerWithEvents />
        </Suspense>
        <ContentBoundary fallback={null}>
          <DailyFootprints />
        </ContentBoundary>
        <ContentBoundary fallback={null}>
          <StarDashLadder />
        </ContentBoundary>
      </PageBody>
    </>
  );
}

export default withMessages(["daily"], DailiesPage);
