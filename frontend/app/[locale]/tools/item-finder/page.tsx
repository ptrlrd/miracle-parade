import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PackageSearch } from "lucide-react";
import { PageData } from "@/app/components/server/PageData";
import { ItemFinder } from "@/app/components/tools/ItemFinder";
import { SectionMark } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("itemFinder");
  return pageMetadata("/tools/item-finder", { title: t("pageTitle"), description: t("lead") });
}

export default async function ItemFinderPage() {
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
            <SectionMark tone="recipes" icon={PackageSearch} className="size-8 sm:size-9" />
            <h1>{t("itemFinder.title")}</h1>
          </div>
          <p className="mt-2 max-w-[68ch] text-small sm:text-base">{t("itemFinder.lead")}</p>
        </header>
        <ItemFinder />
      </div>
    </div>
  );
}
