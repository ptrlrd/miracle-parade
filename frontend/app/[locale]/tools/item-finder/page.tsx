import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import { ItemFinder } from "@/app/components/tools/ItemFinder";
import { pageMetadata } from "@/lib/seo";
import { SharePage } from "@/app/components/share/SharePage";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("itemFinder");
  return pageMetadata("/tools/item-finder", { title: t("pageTitle"), description: t("lead") });
}

async function ItemFinderPage() {
  const t = await getTranslations();

  return (
    <>
      <PageData
        href="/tools/item-finder"
        titleKey="itemFinder.pageTitle"
        descriptionKey="itemFinder.lead"
        kind="WebApplication"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <PageBand
        crumb={{ href: "/tools", label: t("nav.tools") }}
        title={t("itemFinder.title")}
        lead={t("itemFinder.lead")}
        actions={<SharePage title={t("itemFinder.title")} />}
      />
      <PageBody>
        <ItemFinder />
      </PageBody>
    </>
  );
}

export default withMessages(["itemFinder"], ItemFinderPage);
