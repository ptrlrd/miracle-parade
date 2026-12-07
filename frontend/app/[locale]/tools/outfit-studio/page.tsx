import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Shirt } from "lucide-react";
import { PageData } from "@/app/components/server/PageData";
import { OutfitStudio } from "@/app/components/tools/OutfitStudio";
import { SectionMark } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { getWardrobe } from "@/lib/wardrobe";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("studio");
  return pageMetadata("/tools/outfit-studio", {
    title: t("pageTitle"),
    description: t("lead"),
  });
}

export default async function OutfitStudioPage() {
  const [locale, t] = await Promise.all([getLocale() as Promise<Locale>, getTranslations()]);
  const wardrobe = await getWardrobe(locale);

  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/tools/outfit-studio"
        titleKey="studio.pageTitle"
        descriptionKey="studio.lead"
        kind="WebApplication"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <div className="sheet section-clothing flex flex-col gap-4 p-3.5 sm:gap-5 sm:p-[1.625rem]">
        <header>
          <p className="text-fine">
            <Link href="/tools" className="link">
              {t("nav.tools")}
            </Link>
          </p>
          <div className="mt-1 flex items-center gap-2.5">
            <SectionMark tone="clothing" icon={Shirt} className="size-8 sm:size-9" />
            <h1>{t("studio.title")}</h1>
          </div>
          <p className="mt-2 max-w-[68ch] text-small sm:text-base">{t("studio.lead")}</p>
        </header>
        <OutfitStudio wardrobe={wardrobe} />
      </div>
    </div>
  );
}
