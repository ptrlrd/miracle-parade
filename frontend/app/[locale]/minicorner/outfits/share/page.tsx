import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { OutfitShare } from "@/app/components/blueprints/OutfitForm";
import { TitleMark } from "@/app/components/icons/ArtMark";
import { Link } from "@/i18n/navigation";
import { OUTFITS_PATH } from "@/lib/blueprints";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("outfitPosts");
  return { title: t("share"), robots: { index: false, follow: true } };
}

async function ShareOutfitPage() {
  const t = await getTranslations("outfitPosts");
  return (
    <div className="container-page pt-5 sm:pt-8">
      <div className="sheet section-furniture flex flex-col gap-4 p-3.5 sm:gap-5 sm:p-[1.625rem]">
        <header>
          <p className="text-fine">
            <Link href={OUTFITS_PATH} className="link">
              {t("title")}
            </Link>
          </p>
          <div className="mt-1 flex items-center gap-2.5">
            <TitleMark name="mannequin" />
            <h1>{t("share")}</h1>
          </div>
          <p className="mt-2 max-w-measure text-small sm:text-base">{t("shareLead")}</p>
        </header>
        <OutfitShare />
      </div>
    </div>
  );
}

export default withMessages(["catchRecords", "outfitPosts", "tradeBoard"], ShareOutfitPage);
