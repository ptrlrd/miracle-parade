import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { withMessages } from "@/app/components/shell/withMessages";
import { MyEdits } from "@/app/components/contribute/Revisions";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("editor");
  return { title: t("title"), robots: { index: false, follow: false } };
}

function Page() {
  return (
    <Suspense>
      <MyEdits />
    </Suspense>
  );
}

export default withMessages(["isletMap"], Page);
