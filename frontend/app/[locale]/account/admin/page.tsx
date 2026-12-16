import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AdminPage } from "@/app/components/account/AdminPage";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("account.adminPage");
  return { title: t("title"), robots: { index: false, follow: false } };
}

export default function Page() {
  return <AdminPage />;
}
