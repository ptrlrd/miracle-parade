import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { OverlayLink } from "@/app/components/account/OverlayLink";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("overlayLink");
  return { title: t("title"), robots: { index: false, follow: false } };
}

export default function Page() {
  return <OverlayLink />;
}
