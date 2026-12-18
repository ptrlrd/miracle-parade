import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import { ItemFinder } from "@/app/components/tools/ItemFinder";
import { Link } from "@/i18n/navigation";
import { pageMetadata } from "@/lib/seo";
import { TitleMark } from "@/app/components/icons/ArtMark";
import { SharePage } from "@/app/components/share/SharePage";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("itemFinder");
  return pageMetadata("/tools/item-finder", { title: t("pageTitle"), description: t("lead") });
}

async function ItemFinderPage() {
  const t = await getTranslations();

  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/tools/item-finder"
        titleKey="itemFinder.pageTitle"
        descriptionKey="itemFinder.lead"
        kind="WebApplication"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <div className="sheet section-recipes flex flex-col gap-4 p-3.5 sm:gap-5 sm:p-[1.625rem]">
        <header>
          <p className="text-fine">
            <Link href="/tools" className="link">
              {t("nav.tools")}
            </Link>
          </p>
          <div className="mt-1 flex items-center gap-2.5">
            <TitleMark name="finder" />
            <h1 className="min-w-0">{t("itemFinder.title")}</h1>
            <SharePage title={t("itemFinder.title")} className="ms-auto shrink-0" />
          </div>
          <p className="mt-2 max-w-measure text-small sm:text-base">{t("itemFinder.lead")}</p>
        </header>
        <ItemFinder />
      </div>
    </div>
  );
}

export default withMessages(["itemFinder"], ItemFinderPage);
