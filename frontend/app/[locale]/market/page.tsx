import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import { MarketBoard } from "@/app/components/tools/MarketBoard";
import type { Locale } from "@/i18n/locales";
import { getMarketCatalog, getShopCurrencyName } from "@/lib/calculator-data";
import { pageMetadata } from "@/lib/seo";
import { TitleMark } from "@/app/components/icons/ArtMark";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("marketBoard");
  return pageMetadata("/market", { title: t("pageTitle"), description: t("lead") });
}

export default async function MarketBoardPage() {
  const [locale, t] = await Promise.all([getLocale() as Promise<Locale>, getTranslations()]);
  const [catalog, currency] = await Promise.all([
    getMarketCatalog(locale),
    getShopCurrencyName(locale),
  ]);

  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/market"
        titleKey="marketBoard.pageTitle"
        descriptionKey="marketBoard.lead"
        kind="WebApplication"
      />
      <div className="sheet section-gallery p-3.5 sm:p-[1.625rem]">
        <MarketBoard
          catalog={catalog}
          currency={currency}
          heading={
            <div className="flex items-center gap-2.5">
              <TitleMark name="market" className="max-[380px]:hidden" />
              <h1>{t("nav.market")}</h1>
            </div>
          }
        />
      </div>
    </div>
  );
}
