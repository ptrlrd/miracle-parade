import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Bookmark, Plus } from "lucide-react";
import { BlueprintPicks } from "@/app/components/blueprints/BlueprintPicks";
import { BlueprintGallery } from "@/app/components/blueprints/BlueprintGallery";
import { MiniCornerTabs } from "@/app/components/blueprints/MiniCornerTabs";
import { PageData } from "@/app/components/server/PageData";
import { buttonClasses } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { BLUEPRINTS_PATH, SAVED_PATH, SHARE_PATH } from "@/lib/blueprints";
import { getBlueprintTags } from "@/lib/blueprints-server";
import { pageMetadata } from "@/lib/seo";
import { TitleMark } from "@/app/components/icons/ArtMark";
import { SharePage } from "@/app/components/share/SharePage";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("blueprints");
  return pageMetadata(BLUEPRINTS_PATH, { title: t("pageTitle"), description: t("lead") });
}

async function BlueprintsPage() {
  const locale = (await getLocale()) as Locale;
  const [t, tags] = await Promise.all([getTranslations(), getBlueprintTags(locale)]);

  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href={BLUEPRINTS_PATH}
        titleKey="blueprints.pageTitle"
        descriptionKey="blueprints.lead"
        kind="CollectionPage"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <div className="sheet section-furniture flex flex-col gap-4 p-3.5 sm:gap-5 sm:p-[1.625rem]">
        <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
          <div className="min-w-0">
            <p className="text-fine">
              <Link href="/tools" className="link">
                {t("nav.tools")}
              </Link>
            </p>
            <div className="mt-1 flex items-center gap-2.5">
              <TitleMark name="blueprint" />
              <h1 className="min-w-0">{t("blueprints.title")}</h1>
              <SharePage title={t("blueprints.title")} className="ms-auto shrink-0" />
            </div>
            <p className="mt-2 max-w-measure text-small sm:text-base">{t("blueprints.lead")}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={SAVED_PATH} className={buttonClasses({ variant: "secondary" })}>
              <Bookmark aria-hidden className="size-4" strokeWidth={2.6} />
              {t("blueprintSocial.savedTitle")}
            </Link>
            <Link href={SHARE_PATH} className={buttonClasses()}>
              <Plus aria-hidden className="size-4" strokeWidth={2.8} />
              {t("blueprints.share")}
            </Link>
          </div>
        </header>
        <MiniCornerTabs current="blueprint" />
        <Suspense fallback={null}>
          <BlueprintPicks />
        </Suspense>
        <BlueprintGallery tags={tags} />
      </div>
    </div>
  );
}

export default withMessages(["catchRecords", "tradeBoard"], BlueprintsPage);
