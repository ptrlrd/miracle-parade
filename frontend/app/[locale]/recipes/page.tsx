import { BrowsePage, browseMetadata } from "@/app/components/browse/BrowsePage";

export const generateMetadata = () => browseMetadata("recipes");

export default function RecipesPage() {
  return <BrowsePage segment="recipes" />;
}
