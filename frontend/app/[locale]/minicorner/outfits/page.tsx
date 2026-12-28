import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Bookmark, Plus } from "lucide-react";
import { BlueprintGallery } from "@/app/components/blueprints/BlueprintGallery";
import { MiniCornerTabs } from "@/app/components/blueprints/MiniCornerTabs";
import { PageData } from "@/app/components/server/PageData";
import { SharePage } from "@/app/components/share/SharePage";
import { OutfitIdeas } from "@/app/components/blueprints/OutfitIdeas";
import { buttonClasses } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { BLUEPRINTS_PATH, OUTFITS_PATH, OUTFIT_SHARE_PATH, SAVED_PATH } from "@/lib/blueprints";
import { getBlueprintTags } from "@/lib/blueprints-server";
import { firstOutfits, outfitIdeas } from "@/lib/first-pages";
import { pageMetadata } from "@/lib/seo";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("outfitPosts");
  return pageMetadata(OUTFITS_PATH, { title: t("pageTitle"), description: t("lead") });
}

async function OutfitsPage() {
  const locale = (await getLocale()) as Locale;
  const [t, tags, first] = await Promise.all([getTranslations(), getBlueprintTags(locale), firstOutfits()]);
  const ideas = first?.total === 0 ? await outfitIdeas(locale) : [];

  return (
    <>
      <PageData
        href={OUTFITS_PATH}
        titleKey="outfitPosts.pageTitle"
        descriptionKey="outfitPosts.lead"
        kind="CollectionPage"
        parent={{ href: BLUEPRINTS_PATH, nameKey: "blueprints.title" }}
      />
      <PageBand
        crumb={{ href: BLUEPRINTS_PATH, label: t("blueprints.title") }}
        title={t("outfitPosts.title")}
        lead={t("outfitPosts.lead")}
        actions={
          <>
            <SharePage title={t("outfitPosts.title")} />
            <Link href={SAVED_PATH} className={buttonClasses({ variant: "secondary" })}>
              <Bookmark aria-hidden className="size-4" strokeWidth={2.6} />
              {t("blueprintSocial.savedTitle")}
            </Link>
            <Link href={OUTFIT_SHARE_PATH} className={buttonClasses()}>
              <Plus aria-hidden className="size-4" strokeWidth={2.8} />
              {t("outfitPosts.share")}
            </Link>
          </>
        }
      />
      <PageBody>
        <MiniCornerTabs current="outfit" />
        <BlueprintGallery tags={tags} kind="outfit" first={first} />
        <OutfitIdeas sets={ideas} />
      </PageBody>
    </>
  );
}

export default withMessages(["catchRecords", "tradeBoard"], OutfitsPage);
