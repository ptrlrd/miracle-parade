import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Sparkles } from "lucide-react";
import { PageData } from "@/app/components/server/PageData";
import { StarseaCallTracker } from "@/app/components/tools/StarseaCallTracker";
import { SectionMark } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { getStarseaCallData } from "@/lib/calculator-data";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("starseaCall");
  return pageMetadata("/tools/starsea-call-tracker", {
    title: t("pageTitle"),
    description: t("lead"),
  });
}

export default async function StarseaCallTrackerPage() {
  const [locale, t] = await Promise.all([getLocale() as Promise<Locale>, getTranslations()]);
  const { pools, costs, banners } = await getStarseaCallData(locale);

  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/tools/starsea-call-tracker"
        titleKey="starseaCall.pageTitle"
        descriptionKey="starseaCall.lead"
        kind="WebApplication"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <div className="sheet section-starsea flex flex-col gap-4 p-3.5 sm:gap-5 sm:p-[1.625rem]">
        <header>
          <p className="text-fine">
            <Link href="/tools" className="link">
              {t("nav.tools")}
            </Link>
          </p>
          <div className="mt-1 flex items-center gap-2.5">
            <SectionMark tone="starsea" icon={Sparkles} className="size-8 sm:size-9" />
            <h1>{t("starseaCall.title")}</h1>
          </div>
          <p className="mt-2 max-w-[68ch] text-small sm:text-base">{t("starseaCall.lead")}</p>
        </header>
        <StarseaCallTracker pools={pools} costs={costs} banners={banners} />
      </div>
    </div>
  );
}
