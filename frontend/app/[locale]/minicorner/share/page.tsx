import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { BlueprintShare } from "@/app/components/blueprints/BlueprintForm";
import type { Locale } from "@/i18n/locales";
import { BLUEPRINTS_PATH } from "@/lib/blueprints";
import { getBlueprintTags } from "@/lib/blueprints-server";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("blueprints");
  return { title: t("share"), robots: { index: false, follow: true } };
}

async function ShareBlueprintPage() {
  const locale = (await getLocale()) as Locale;
  const [t, tags] = await Promise.all([getTranslations("blueprints"), getBlueprintTags(locale)]);

  return (
    <>
      <PageBand crumb={{ href: BLUEPRINTS_PATH, label: t("title") }} title={t("share")} lead={t("shareLead")} />
      <PageBody>
        <BlueprintShare tags={tags} />
      </PageBody>
    </>
  );
}

export default withMessages(["catchRecords", "tradeBoard"], ShareBlueprintPage);
