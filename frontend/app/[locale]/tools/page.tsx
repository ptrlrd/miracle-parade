import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import StubPage, { type PlannedItem } from "@/app/components/shell/StubPage";
import { pageMetadata } from "@/lib/seo";

const PLANNED = ["a", "b", "c"] as const;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations();
  return pageMetadata("/tools", { title: t("nav.tools"), description: t("stubs.tools.lead") });
}

export default async function ToolsPage() {
  const t = await getTranslations();
  const planned: PlannedItem[] = PLANNED.map((key) => ({
    title: t(`stubs.tools.planned.${key}.title`),
    body: t(`stubs.tools.planned.${key}.body`),
  }));
  return (
    <StubPage
      title={t("nav.tools")}
      lead={t("stubs.tools.lead")}
      empty={t("shell.stubEmptyTools")}
      planned={planned}
    />
  );
}
