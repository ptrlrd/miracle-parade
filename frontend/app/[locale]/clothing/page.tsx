import { BrowsePage, browseMetadata } from "@/app/components/browse/BrowsePage";

export const generateMetadata = () => browseMetadata("clothing");

export default function ClothingPage() {
  return <BrowsePage segment="clothing" />;
}
