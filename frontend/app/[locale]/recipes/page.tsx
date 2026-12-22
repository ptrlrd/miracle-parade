import { getTranslations } from "next-intl/server";
import { BrowsePage, browseMetadata } from "@/app/components/browse/BrowsePage";
import { RulesJump } from "@/app/components/browse/RulesJump";
import { CookingRules } from "@/app/components/recipes/CookingRules";
import { Link } from "@/i18n/navigation";
import { CHEF_LEVELS_PATH } from "@/lib/chef-levels";

export const generateMetadata = () => browseMetadata("recipes");

async function RecipeLinks() {
  const t = await getTranslations("chefLevels");
  return (
    <>
      <p className="-mt-1 text-small">
        <Link href={CHEF_LEVELS_PATH} className="link tap">
          {t("browseLink")}
        </Link>
      </p>
      <RulesJump keys={["chefLevels", "proficiency", "cookware", "miracleFeasts", "mealEffects"]} />
    </>
  );
}

export default function RecipesPage() {
  return <BrowsePage segment="recipes" showcase={<RecipeLinks />} below={<CookingRules />} cook={{ open: false }} />;
}
