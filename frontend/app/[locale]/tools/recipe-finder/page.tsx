import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { CookingPot } from "lucide-react";
import { PageData } from "@/app/components/server/PageData";
import { RecipeFinder } from "@/app/components/tools/RecipeFinder";
import { SectionMark } from "@/app/components/ui";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { getRecipeFinderData, getShopCurrencyName } from "@/lib/calculator-data";
import { pageMetadata } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("recipeFinder");
  return pageMetadata("/tools/recipe-finder", {
    title: t("pageTitle"),
    description: t("lead"),
  });
}

export default async function RecipeFinderPage() {
  const [locale, t] = await Promise.all([getLocale() as Promise<Locale>, getTranslations()]);
  const [data, currency] = await Promise.all([
    getRecipeFinderData(locale),
    getShopCurrencyName(locale),
  ]);

  return (
    <div className="container-page pt-5 sm:pt-8">
      <PageData
        href="/tools/recipe-finder"
        titleKey="recipeFinder.pageTitle"
        descriptionKey="recipeFinder.lead"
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
            <SectionMark tone="recipes" icon={CookingPot} className="size-8 sm:size-9" />
            <h1>{t("recipeFinder.title")}</h1>
          </div>
          <p className="mt-2 max-w-[68ch] text-small sm:text-base">{t("recipeFinder.lead")}</p>
        </header>
        <RecipeFinder recipes={data.recipes} ingredients={data.ingredients} currency={currency} />
      </div>
    </div>
  );
}
