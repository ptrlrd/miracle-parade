import { getTranslations } from "next-intl/server";
import { BrowsePage, browseMetadata } from "@/app/components/browse/BrowsePage";
import { Link } from "@/i18n/navigation";
import { CHEF_LEVELS_PATH } from "@/lib/chef-levels";

export const generateMetadata = () => browseMetadata("recipes");

async function ChefLevelLink() {
  const t = await getTranslations("chefLevels");
  return (
    <p className="-mt-1 text-small">
      <Link href={CHEF_LEVELS_PATH} className="link">
        {t("browseLink")}
      </Link>
    </p>
  );
}

export default function RecipesPage() {
  return <BrowsePage segment="recipes" showcase={<ChefLevelLink />} />;
}
