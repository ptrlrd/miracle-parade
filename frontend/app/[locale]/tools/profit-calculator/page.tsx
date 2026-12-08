import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Coins } from "lucide-react";
import { PageData } from "@/app/components/server/PageData";
import { ProfitCalculator } from "@/app/components/tools/ProfitCalculator";
import { SectionMark } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { getSellables, getShopCurrencyName } from "@/lib/calculator-data";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("profit");
  return pageMetadata("/tools/profit-calculator", {
    title: t("pageTitle"),
    description: t("lead"),
  });
}

export default async function ProfitCalculatorPage() {
  const [locale, t] = await Promise.all([getLocale() as Promise<Locale>, getTranslations()]);
  const [items, currency] = await Promise.all([getSellables(locale), getShopCurrencyName(locale)]);

  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/tools/profit-calculator"
        titleKey="profit.pageTitle"
        descriptionKey="profit.lead"
        kind="WebApplication"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <div className="sheet section-gallery flex flex-col gap-4 p-3.5 sm:gap-5 sm:p-[1.625rem]">
        <header>
          <p className="text-fine">
            <Link href="/tools" className="link">
              {t("nav.tools")}
            </Link>
          </p>
          <div className="mt-1 flex items-center gap-2.5">
            <SectionMark tone="gallery" icon={Coins} className="size-8 sm:size-9" />
            <h1>{t("profit.title")}</h1>
          </div>
          <p className="mt-2 max-w-[68ch] text-small sm:text-base">{t("profit.lead")}</p>
        </header>
        <ProfitCalculator items={items} currency={currency} />
      </div>
    </div>
  );
}
