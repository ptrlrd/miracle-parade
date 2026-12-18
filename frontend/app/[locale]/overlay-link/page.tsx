import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { OverlayLink } from "@/app/components/account/OverlayLink";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("overlayLink");
  return { title: t("title"), robots: { index: false, follow: false } };
}

function Page() {
  return <OverlayLink />;
}

export default withMessages(["overlayLink"], Page);
