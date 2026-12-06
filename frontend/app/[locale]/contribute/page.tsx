import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { NamingQueue } from "@/app/components/contribute/NamingQueue";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("editor");
  return { title: t("title"), robots: { index: false, follow: false } };
}

export default function Page() {
  return (
    <Suspense>
      <NamingQueue />
    </Suspense>
  );
}
