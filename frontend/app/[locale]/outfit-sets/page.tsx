import { BrowsePage, browseMetadata } from "@/app/components/browse/BrowsePage";

export const generateMetadata = () => browseMetadata("outfit-sets");

export default function OutfitSetsPage() {
  return <BrowsePage segment="outfit-sets" />;
}
