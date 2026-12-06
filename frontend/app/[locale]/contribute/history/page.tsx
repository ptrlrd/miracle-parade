import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { HistoryView } from "@/app/components/contribute/Revisions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("editor");
  return { title: t("title"), robots: { index: false, follow: false } };
}

export default function Page() {
  return (
    <Suspense>
      <HistoryView />
    </Suspense>
  );
}
