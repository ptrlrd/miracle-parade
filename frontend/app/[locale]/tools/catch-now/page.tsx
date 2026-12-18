import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import { CatchNow } from "@/app/components/tools/CatchNow";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { pageMetadata } from "@/lib/seo";
import { getTodayEntries } from "@/lib/today-entries";
import { TitleMark } from "@/app/components/icons/ArtMark";
import { SharePage } from "@/app/components/share/SharePage";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("catch");
  return pageMetadata("/tools/catch-now", { title: t("pageTitle"), description: t("lead") });
}

async function CatchNowPage() {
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
            <TitleMark name="fish" />
            <h1 className="min-w-0">{t("catch.title")}</h1>
            <SharePage title={t("catch.title")} className="ms-auto shrink-0" />
          </div>
          <p className="mt-2 max-w-measure text-small sm:text-base">{t("catch.lead")}</p>
        </header>
        <CatchNow entries={entries} />
      </div>
    </div>
  );
}

export default withMessages(["browse", "catch", "home"], CatchNowPage);
