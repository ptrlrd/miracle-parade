import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { UninstallSurvey } from "@/app/components/account/UninstallSurvey";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("uninstall");
  return { title: t("title"), robots: { index: false, follow: false } };
}

function Page() {
  return <UninstallSurvey />;
}

export default withMessages(["detail", "uninstall"], Page);
