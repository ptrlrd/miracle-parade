import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { UninstallSurvey } from "@/app/components/account/UninstallSurvey";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("uninstall");
  return { title: t("title"), robots: { index: false, follow: false } };
}

export default function Page() {
  return <UninstallSurvey />;
}
