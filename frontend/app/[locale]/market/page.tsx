import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import { MarketBoard } from "@/app/components/tools/MarketBoard";
import type { Locale } from "@/i18n/locales";
import { getMarketCatalog, getShopCurrencyName } from "@/lib/calculator-data";
import { pageMetadata } from "@/lib/seo";
import { SharePage } from "@/app/components/share/SharePage";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketBoard");
  return pageMetadata("/market", { title: t("pageTitle"), description: t("lead") });
}

async function MarketBoardPage() {
  const [locale, t] = await Promise.all([getLocale() as Promise<Locale>, getTranslations()]);
  const [catalog, currency] = await Promise.all([
    getMarketCatalog(locale),
    getShopCurrencyName(locale),
  ]);

  return (
    <>
      <PageData
        href="/market"
        titleKey="marketBoard.pageTitle"
        descriptionKey="marketBoard.lead"
        kind="WebApplication"
      />
      <MarketBoard
        catalog={catalog}
        currency={currency}
        title={t("nav.market")}
        share={<SharePage title={t("nav.market")} />}
      />
    </>
  );
}

export default withMessages(["biome", "browse", "catchRecords", "detail", "marketBoard", "profit", "shareCard", "studio", "tradeBoard", "uidImport"], MarketBoardPage);
