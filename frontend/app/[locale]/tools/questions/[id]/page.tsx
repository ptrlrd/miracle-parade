import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { QuestionPage } from "@/app/components/tools/Questions";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("questions");
  return { title: t("title"), robots: { index: false, follow: false } };
}

async function QuestionRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  return (
    <div className="container-page pt-5 sm:pt-8">
      <div className="sheet section-neighbors p-3.5 sm:p-[1.625rem]">
        <QuestionPage id={id} />
      </div>
    </div>
  );
}

export default withMessages(["catchRecords", "questions"], QuestionRoute);
