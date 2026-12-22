import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import { getArborView } from "@/app/components/tools/luca-arbor-data";
import { LucaArborAbout, LucaArborInfoButton } from "@/app/components/tools/LucaArborInfo";
import { LucaArborPlanner } from "@/app/components/tools/LucaArborPlanner";
import type { Locale } from "@/i18n/locales";
import { getArborData } from "@/lib/calculator-data";
import { pageMetadata } from "@/lib/seo";
import { Link } from "@/i18n/navigation";
import { ARBOR_GUIDE } from "@/lib/luca-arbor";
import { SharePage } from "@/app/components/share/SharePage";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("lucaArbor");
  return pageMetadata("/tools/luca-arbor-planner", {
    title: t("pageTitle"),
    description: t("lead"),
  });
}

async function LucaArborPlannerPage() {
  const [locale, t] = await Promise.all([getLocale() as Promise<Locale>, getTranslations()]);
  const [{ levels, currency }, view] = await Promise.all([getArborData(locale), getArborView(locale)]);
  const about = (
    <>
      <p>{t("lucaArbor.lead")}</p>
      <p>{t("lucaArbor.treeNote")}</p>
      <p>{t("lucaArbor.highlightsNote")}</p>
      <p>{t("lucaArbor.daysNote")}</p>
      <p>{t("lucaArbor.nodesLead")}</p>
      <p>
        {t("lucaArbor.levelsNote")}{" "}
        <Link href={ARBOR_GUIDE} className="link">
          {t("lucaArbor.guideLink")}
        </Link>
      </p>
    </>
  );

  return (
    <>
      <PageData
        href="/tools/luca-arbor-planner"
        titleKey="lucaArbor.pageTitle"
        descriptionKey="lucaArbor.lead"
        kind="WebApplication"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <PageBand
        crumb={{ href: "/tools", label: t("nav.tools") }}
        title={t("lucaArbor.title")}
        actions={
          <>
            <LucaArborInfoButton>{about}</LucaArborInfoButton>
            <SharePage title={t("lucaArbor.title")} />
          </>
        }
      />
      <PageBody>
        <LucaArborPlanner
          levels={levels}
          currency={currency}
          view={view.levels}
          costLabel={view.costLabel}
          rewardLabel={view.rewardLabel}
        />
        <LucaArborAbout>{about}</LucaArborAbout>
      </PageBody>
    </>
  );
}

export default withMessages(["lucaArbor"], LucaArborPlannerPage);
