import { BrowsePage, browseMetadata } from "@/app/components/browse/BrowsePage";

export const generateMetadata = () => browseMetadata("islets");

export default function IsletsPage() {
  return <BrowsePage segment="islets" />;
}
