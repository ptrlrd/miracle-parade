import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { PageData } from "@/app/components/server/PageData";
import { RecipeFinder } from "@/app/components/tools/RecipeFinder";
import { RecipeFinderList } from "@/app/components/tools/RecipeFinderList";
import type { Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import { CHEF_LEVELS_PATH } from "@/lib/chef-levels";
import { getRecipeFinderData, getShopCurrencyName } from "@/lib/calculator-data";
import { pageMetadata } from "@/lib/seo";
import { TitleMark } from "@/app/components/icons/ArtMark";
import { SharePage } from "@/app/components/share/SharePage";
import { withMessages } from "@/app/components/shell/withMessages";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("recipeFinder");
  return pageMetadata("/tools/recipe-finder", {
    title: t("pageTitle"),
    description: t("lead"),
  });
}

async function RecipeFinderPage() {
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
            <TitleMark name="pot" />
            <h1 className="min-w-0">{t("recipeFinder.title")}</h1>
            <SharePage title={t("recipeFinder.title")} className="ms-auto shrink-0" />
          </div>
          <p className="mt-2 max-w-measure text-small sm:text-base">{t("recipeFinder.lead")}</p>
          <p className="mt-2 text-small">
            <Link href={CHEF_LEVELS_PATH} className="link">
              {t("chefLevels.browseLink")}
            </Link>
          </p>
        </header>
        <RecipeFinder recipes={data.recipes} ingredients={data.ingredients} currency={currency} />
        <RecipeFinderList
          recipes={data.recipes}
          ingredients={data.ingredients}
          unrecorded={data.unrecorded}
        />
      </div>
    </div>
  );
}

export default withMessages(["recipeFinder"], RecipeFinderPage);
