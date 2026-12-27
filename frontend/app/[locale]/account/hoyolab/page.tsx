import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { HoyolabPage } from "@/app/components/account/hoyolab/HoyolabPage";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("hoyolab");
  return { title: t("title"), referrer: "no-referrer", robots: { index: false, follow: false } };
}

function Page() {
  return <HoyolabPage />;
}

export default withMessages(["hoyolab"], Page);
