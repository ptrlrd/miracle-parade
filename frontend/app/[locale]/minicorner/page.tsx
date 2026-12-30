import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { ContentBoundary } from "@/app/components/server/ContentBoundary";
import { Bookmark, Plus } from "lucide-react";
import { BlueprintPicks } from "@/app/components/blueprints/BlueprintPicks";
import { BlueprintGallery } from "@/app/components/blueprints/BlueprintGallery";
import { MiniCornerRanks } from "@/app/components/blueprints/MiniCornerRanks";
import { MiniCornerTabs } from "@/app/components/blueprints/MiniCornerTabs";
import { YourChecklists } from "@/app/components/blueprints/YourChecklists";
import { FragmentForward } from "@/app/components/data/FragmentForward";
import { PageData } from "@/app/components/server/PageData";
import { buttonClasses } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { BLUEPRINTS_PATH, SAVED_PATH, SHARE_PATH } from "@/lib/blueprints";
import { getBlueprintTags } from "@/lib/blueprints-server";
import { pageMetadata } from "@/lib/seo";
import { SharePage } from "@/app/components/share/SharePage";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("blueprints");
  return pageMetadata(BLUEPRINTS_PATH, { title: t("pageTitle"), description: t("lead") });
}

async function BlueprintsPage() {
  const locale = (await getLocale()) as Locale;
  const [t, tags] = await Promise.all([getTranslations(), getBlueprintTags(locale)]);

  return (
    <>
      <FragmentForward landing="/minicorner" />
      <PageData
        href={BLUEPRINTS_PATH}
        titleKey="blueprints.pageTitle"
        descriptionKey="blueprints.lead"
        kind="CollectionPage"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <PageBand
        crumb={{ href: "/tools", label: t("nav.tools") }}
        title={t("blueprints.title")}
        lead={t("blueprints.lead")}
        actions={
          <>
            <SharePage title={t("blueprints.title")} />
            <Link href={SAVED_PATH} className={buttonClasses({ variant: "secondary" })}>
              <Bookmark aria-hidden className="size-4" strokeWidth={2.6} />
              {t("blueprintSocial.savedTitle")}
            </Link>
            <Link href={SHARE_PATH} className={buttonClasses()}>
              <Plus aria-hidden className="size-4" strokeWidth={2.8} />
              {t("blueprints.share")}
            </Link>
          </>
        }
      />
      <PageBody>
        <MiniCornerTabs current="blueprint" />
        <YourChecklists />
        <ContentBoundary fallback={null}>
          <BlueprintPicks />
        </ContentBoundary>
        <BlueprintGallery tags={tags} />
        <ContentBoundary fallback={null}>
          <MiniCornerRanks />
        </ContentBoundary>
      </PageBody>
    </>
  );
}

export default withMessages(["catchRecords", "checklists", "tradeBoard"], BlueprintsPage);
