import { BrowsePage, browseMetadata } from "@/app/components/browse/BrowsePage";

export const generateMetadata = () => browseMetadata("items");

export default function ItemsPage() {
  return <BrowsePage segment="items" />;
}
