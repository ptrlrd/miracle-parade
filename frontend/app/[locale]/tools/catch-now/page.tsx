import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Fish } from "lucide-react";
import { PageData } from "@/app/components/server/PageData";
import { CatchNow } from "@/app/components/tools/CatchNow";
import { SectionMark } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { pageMetadata } from "@/lib/seo";
import { getTodayEntries } from "@/lib/today-entries";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("catch");
  return pageMetadata("/tools/catch-now", { title: t("pageTitle"), description: t("lead") });
}

export default async function CatchNowPage() {
  const [locale, t] = await Promise.all([getLocale() as Promise<Locale>, getTranslations()]);
  const entries = await getTodayEntries(locale);

  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/tools/catch-now"
        titleKey="catch.pageTitle"
        descriptionKey="catch.lead"
        kind="WebApplication"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <div className="sheet section-gallery flex flex-col gap-4 p-3.5 sm:gap-5 sm:p-[1.625rem]">
        <header>
          <p className="text-fine">
            <Link href="/tools" className="link">
              {t("nav.tools")}
            </Link>
          </p>
          <div className="mt-1 flex items-center gap-2.5">
            <SectionMark tone="gallery" icon={Fish} className="size-8 sm:size-9" />
            <h1>{t("catch.title")}</h1>
          </div>
          <p className="mt-2 max-w-[68ch] text-small sm:text-base">{t("catch.lead")}</p>
        </header>
        <CatchNow entries={entries} />
      </div>
    </div>
  );
}
