import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ChecklistPage } from "@/app/components/blueprints/ChecklistPage";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("checklists");
  return { title: t("pageTitle"), description: t("metaDescription"), robots: { index: false, follow: false } };
}

function BlueprintChecklistPage() {
  return <ChecklistPage />;
}

export default withMessages(["catchRecords", "checklists", "tradeBoard"], BlueprintChecklistPage);
