import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import { CraftingCalculator } from "@/app/components/tools/CraftingCalculator";
import type { Locale } from "@/i18n/locales";
import { getCraftData, getShopCurrencyName } from "@/lib/calculator-data";
import { pageMetadata } from "@/lib/seo";
import { SharePage } from "@/app/components/share/SharePage";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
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
    <>
      <PageData
        href="/tools/crafting-calculator"
        titleKey="crafting.pageTitle"
        descriptionKey="crafting.lead"
        kind="WebApplication"
        parent={{ href: "/tools", nameKey: "toolsPage.title" }}
      />
      <PageBand
        crumb={{ href: "/tools", label: t("nav.tools") }}
        title={t("crafting.title")}
        lead={t("crafting.lead")}
        actions={<SharePage title={t("crafting.title")} />}
      />
      <PageBody>
        <CraftingCalculator data={data} currency={currency} />
      </PageBody>
    </>
  );
}

export default withMessages(["crafting"], CraftingCalculatorPage);
