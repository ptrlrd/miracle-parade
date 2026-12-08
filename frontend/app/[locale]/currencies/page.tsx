import { BrowsePage, browseMetadata } from "@/app/components/browse/BrowsePage";

export const generateMetadata = () => browseMetadata("currencies");

export default function CurrenciesPage() {
  return <BrowsePage segment="currencies" />;
}
