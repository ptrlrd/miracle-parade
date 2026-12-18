import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { SavedBlueprints } from "@/app/components/blueprints/SavedBlueprints";
import { TitleMark } from "@/app/components/icons/ArtMark";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { BLUEPRINTS_PATH } from "@/lib/blueprints";
import { getBlueprintTags } from "@/lib/blueprints-server";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("blueprintSocial");
  return { title: t("savedTitle"), robots: { index: false, follow: false } };
}

async function SavedPage() {
  const locale = (await getLocale()) as Locale;
  const [t, tb, tags] = await Promise.all([
    getTranslations("blueprintSocial"),
    getTranslations("blueprints"),
    getBlueprintTags(locale),
  ]);
  return (
    <div className="container-page pt-5 sm:pt-8">
      <div className="sheet section-furniture flex flex-col gap-5 p-3.5 sm:p-[1.625rem]">
        <header>
          <p className="text-fine">
            <Link href={BLUEPRINTS_PATH} className="link">
              {tb("title")}
            </Link>
          </p>
          <div className="mt-1 flex items-center gap-2.5">
            <TitleMark name="blueprint" />
            <h1>{t("savedTitle")}</h1>
          </div>
          <p className="mt-2 max-w-measure text-small sm:text-base">{t("savedLead")}</p>
        </header>
        <SavedBlueprints tags={tags} />
      </div>
    </div>
  );
}

export default withMessages(["catchRecords", "tradeBoard"], SavedPage);
