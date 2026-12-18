import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import { CraftingCalculator } from "@/app/components/tools/CraftingCalculator";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { getCraftData, getShopCurrencyName } from "@/lib/calculator-data";
import { pageMetadata } from "@/lib/seo";
import { TitleMark } from "@/app/components/icons/ArtMark";
import { SharePage } from "@/app/components/share/SharePage";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("crafting");
  return pageMetadata("/tools/crafting-calculator", {
    title: t("pageTitle"),
    description: t("lead"),
  });
}

async function CraftingCalculatorPage() {
  const [locale, t] = await Promise.all([getLocale() as Promise<Locale>, getTranslations()]);
  const [data, currency] = await Promise.all([getCraftData(locale), getShopCurrencyName(locale)]);

  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/tools/crafting-calculator"
        titleKey="crafting.pageTitle"
        descriptionKey="crafting.lead"
        kind="WebApplication"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <div className="sheet section-recipes flex flex-col gap-4 p-3.5 sm:gap-5 sm:p-[1.625rem]">
        <header>
          <p className="text-fine">
            <Link href="/tools" className="link">
              {t("nav.tools")}
            </Link>
          </p>
          <div className="mt-1 flex items-center gap-2.5">
            <TitleMark name="hammer" />
            <h1 className="min-w-0">{t("crafting.title")}</h1>
            <SharePage title={t("crafting.title")} className="ms-auto shrink-0" />
          </div>
          <p className="mt-2 max-w-measure text-small sm:text-base">{t("crafting.lead")}</p>
        </header>
        <CraftingCalculator data={data} currency={currency} />
      </div>
    </div>
  );
}

export default withMessages(["crafting"], CraftingCalculatorPage);
