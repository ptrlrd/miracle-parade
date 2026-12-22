import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import { QuestionList } from "@/app/components/tools/Questions";
import { MiniCornerTabs } from "@/app/components/blueprints/MiniCornerTabs";
import { BLUEPRINTS_PATH } from "@/lib/blueprints";
import { QUESTIONS_PATH } from "@/lib/questions";
import { pageMetadata } from "@/lib/seo";
import { SharePage } from "@/app/components/share/SharePage";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("questions");
  return pageMetadata(QUESTIONS_PATH, { title: t("pageTitle"), description: t("lead") });
}

async function QuestionsPage() {
  const t = await getTranslations();

  return (
    <>
      <PageData
        href={QUESTIONS_PATH}
        titleKey="questions.pageTitle"
        descriptionKey="questions.lead"
        kind="WebApplication"
        parent={{ href: BLUEPRINTS_PATH, nameKey: "blueprints.title" }}
      />
      <PageBand
        crumb={{ href: BLUEPRINTS_PATH, label: t("blueprints.title") }}
        title={t("questions.title")}
        lead={t("questions.lead")}
        actions={<SharePage title={t("questions.title")} />}
      />
      <PageBody>
        <MiniCornerTabs current="question" />
        <QuestionList />
      </PageBody>
    </>
  );
}

export default withMessages(["catchRecords", "questions"], QuestionsPage);
