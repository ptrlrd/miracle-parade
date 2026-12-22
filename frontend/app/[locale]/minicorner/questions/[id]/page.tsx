import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { QuestionPage } from "@/app/components/tools/Questions";
import { PageBody } from "@/app/components/shell/PageBand";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("questions");
  return { title: t("title"), robots: { index: false, follow: false } };
}

async function QuestionRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  return (
    <PageBody className="pt-5 sm:pt-8">
      <QuestionPage id={id} />
    </PageBody>
  );
}

export default withMessages(["catchRecords", "questions"], QuestionRoute);
