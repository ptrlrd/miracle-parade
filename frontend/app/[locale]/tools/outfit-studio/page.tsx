import type { Metadata } from "next";
import { preload } from "react-dom";
import { getLocale, getTranslations } from "next-intl/server";
import { Shirt } from "lucide-react";
import { PageData } from "@/app/components/server/PageData";
import { Studio } from "@/app/components/studio/Studio";
import { StudioSeo } from "@/app/components/studio/StudioSeo";
import { StudioShareButton } from "@/app/components/studio/StudioShareButton";
import { SectionMark } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { MODELS_URL } from "@/lib/site";
import { getStudioCatalog } from "@/lib/wardrobe";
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
  const catalog = await getStudioCatalog(locale);
  if (MODELS_URL) {
    preload(`${MODELS_URL}/c/manifest.json`, { as: "fetch", crossOrigin: "anonymous" });
    preload(`${MODELS_URL}/c/body.glb`, { as: "fetch", crossOrigin: "anonymous" });
  }

  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/tools/outfit-studio"
        titleKey="studio.pageTitle"
        descriptionKey="studio.lead"
        kind="WebApplication"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <div className="sheet section-clothing flex flex-col gap-3 p-3.5 sm:gap-4 sm:p-[1.625rem] lg:gap-5">
        <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div className="min-w-0">
            <p className="text-fine">
              <Link href="/tools" className="link">
                {t("nav.tools")}
              </Link>
            </p>
            <div className="mt-1 flex items-center gap-2.5">
              <SectionMark tone="clothing" icon={Shirt} className="size-8 sm:size-9" />
              <h1>{t("studio.title")}</h1>
            </div>
          </div>
          <StudioShareButton className="max-sm:hidden" />
        </header>
        <Studio wardrobe={catalog.wardrobe} sets={catalog.sets} />
        <StudioSeo pieces={catalog.counts.pieces} sets={catalog.counts.sets} lead={t("studio.lead")} />
      </div>
    </div>
  );
}
