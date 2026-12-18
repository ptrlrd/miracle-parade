import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { BlueprintShare } from "@/app/components/blueprints/BlueprintForm";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { BLUEPRINTS_PATH } from "@/lib/blueprints";
import { getBlueprintTags } from "@/lib/blueprints-server";
import { TitleMark } from "@/app/components/icons/ArtMark";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("blueprints");
  return { title: t("share"), robots: { index: false, follow: true } };
}

async function ShareBlueprintPage() {
  const locale = (await getLocale()) as Locale;
  const [t, tags] = await Promise.all([getTranslations("blueprints"), getBlueprintTags(locale)]);

  return (
    <div className="container-page pt-5 sm:pt-8">
      <div className="sheet section-furniture flex flex-col gap-4 p-3.5 sm:gap-5 sm:p-[1.625rem]">
        <header>
          <p className="text-fine">
            <Link href={BLUEPRINTS_PATH} className="link">
              {t("title")}
            </Link>
          </p>
          <div className="mt-1 flex items-center gap-2.5">
            <TitleMark name="blueprint" />
            <h1>{t("share")}</h1>
          </div>
          <p className="mt-2 max-w-measure text-small sm:text-base">{t("shareLead")}</p>
        </header>
        <BlueprintShare tags={tags} />
      </div>
    </div>
  );
}

export default withMessages(["catchRecords", "tradeBoard"], ShareBlueprintPage);
