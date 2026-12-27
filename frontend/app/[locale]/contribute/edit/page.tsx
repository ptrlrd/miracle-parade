import { Suspense } from "react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { EditForm } from "@/app/components/contribute/EditForm";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("editor");
  return { title: t("title"), robots: { index: false, follow: false } };
}

function Page() {
  return (
    <Suspense>
      <EditForm />
    </Suspense>
  );
}

export default withMessages(["detail", "guides", "isletMap"], Page);
