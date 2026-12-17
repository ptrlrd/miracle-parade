import { getTranslations } from "next-intl/server";
import { BrowsePage, browseMetadata } from "@/app/components/browse/BrowsePage";
import { buttonClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { CHEF_LEVELS_PATH } from "@/lib/chef-levels";

export const generateMetadata = () => browseMetadata("recipes");

async function RecipeLinks() {
  const t = await getTranslations("chefLevels");
  return (
    <p className="-mt-1 flex flex-wrap items-center gap-x-5 gap-y-2 text-small">
      <Link href="/tools/recipe-finder" className={buttonClasses({ size: "compact" })}>
        {t("finderLink")}
      </Link>
      <Link href={CHEF_LEVELS_PATH} className="link">
        {t("browseLink")}
      </Link>
    </p>
  );
}

export default function RecipesPage() {
  return <BrowsePage segment="recipes" showcase={<RecipeLinks />} />;
}
