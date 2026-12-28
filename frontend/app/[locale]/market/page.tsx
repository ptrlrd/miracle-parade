import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import { MarketBoard } from "@/app/components/tools/MarketBoard";
import { ScanWords } from "@/app/components/tools/scan-words";
import type { Locale } from "@/i18n/locales";
import { hasOwnMessage } from "@/i18n/messages";
import { getMarketCatalog, getMarketCrops, getShopCurrencyName } from "@/lib/calculator-data";
import { DEFAULT_SERVER } from "@/lib/daily-reset";
import { TIMED_WORDS, type TimedWord } from "@/lib/planet-scan";
import { pageMetadata } from "@/lib/seo";
import { SharePage } from "@/app/components/share/SharePage";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketBoard");
  return pageMetadata("/market", { title: t("pageTitle"), description: t("lead") });
}

async function translatedWords(locale: Locale): Promise<TimedWord[]> {
  const own = await Promise.all(TIMED_WORDS.map((word) => hasOwnMessage(locale, `marketBoard.${word}`)));
  return TIMED_WORDS.filter((_, at) => own[at]);
}

async function MarketBoardPage() {
  const [locale, t] = await Promise.all([getLocale() as Promise<Locale>, getTranslations()]);
  const [catalog, firstCrops, currency, translated] = await Promise.all([
    getMarketCatalog(locale),
    getMarketCrops(DEFAULT_SERVER, locale),
    getShopCurrencyName(locale),
    translatedWords(locale),
  ]);

  return (
    <>
      <PageData
        href="/market"
        titleKey="marketBoard.pageTitle"
        descriptionKey="marketBoard.lead"
        kind="WebApplication"
      />
      <ScanWords translated={translated}>
        <MarketBoard
          catalog={catalog}
          firstCrops={firstCrops}
          currency={currency}
          title={t("nav.market")}
          share={<SharePage title={t("nav.market")} />}
        />
      </ScanWords>
    </>
  );
}

export default withMessages(["biome", "browse", "catchRecords", "detail", "marketBoard", "profit", "shareCard", "studio", "tradeBoard", "uidImport"], MarketBoardPage);
