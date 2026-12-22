import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { OutfitShare } from "@/app/components/blueprints/OutfitForm";
import { OUTFITS_PATH } from "@/lib/blueprints";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("outfitPosts");
  return { title: t("share"), robots: { index: false, follow: true } };
}

async function ShareOutfitPage() {
  const t = await getTranslations("outfitPosts");
  return (
    <>
      <PageBand crumb={{ href: OUTFITS_PATH, label: t("title") }} title={t("share")} lead={t("shareLead")} />
      <PageBody>
        <OutfitShare />
      </PageBody>
    </>
  );
}

export default withMessages(["catchRecords", "outfitPosts", "tradeBoard"], ShareOutfitPage);
