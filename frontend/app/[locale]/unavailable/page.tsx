import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ServerErrorView } from "@/app/components/shell/ServerErrorView";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("serverError");
  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

export default function UnavailablePage() {
  return <ServerErrorView reload />;
}
