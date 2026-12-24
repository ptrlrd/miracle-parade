import type { Metadata } from "next";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { MissedSuggestions } from "@/app/components/shell/MissedSuggestions";
import { NotFoundView } from "@/app/components/shell/NotFoundView";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("notFound");
  return { title: t("metaTitle"), robots: { index: false, follow: true } };
}

export default function SimilarPage() {
  return (
    <NotFoundView
      suggestions={
        <Suspense fallback={null}>
          <MissedSuggestions />
        </Suspense>
      }
    />
  );
}
