import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AdminPage } from "@/app/components/account/AdminPage";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account.adminPage");
  return { title: t("title"), robots: { index: false, follow: false } };
}

function Page() {
  return <AdminPage />;
}

export default withMessages(["marketBoard", "profit", "tradeBoard", "uninstall"], Page);
