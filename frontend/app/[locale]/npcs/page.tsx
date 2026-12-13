import { BrowsePage, browseMetadata } from "@/app/components/browse/BrowsePage";

export const generateMetadata = () => browseMetadata("npcs");

export default function NpcsPage() {
  return <BrowsePage segment="npcs" />;
}
