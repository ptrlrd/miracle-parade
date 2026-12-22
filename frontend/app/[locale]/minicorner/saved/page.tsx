import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { SavedBlueprints } from "@/app/components/blueprints/SavedBlueprints";
import type { Locale } from "@/i18n/locales";
import { BLUEPRINTS_PATH } from "@/lib/blueprints";
import { getBlueprintTags } from "@/lib/blueprints-server";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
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
    <>
      <PageBand crumb={{ href: BLUEPRINTS_PATH, label: tb("title") }} title={t("savedTitle")} lead={t("savedLead")} />
      <PageBody>
        <SavedBlueprints tags={tags} />
      </PageBody>
    </>
  );
}

export default withMessages(["catchRecords", "tradeBoard"], SavedPage);
