import { BrowsePage, browseMetadata } from "@/app/components/browse/BrowsePage";

export const generateMetadata = () => browseMetadata("neighbors");

export default function NeighborsPage() {
  return <BrowsePage segment="neighbors" />;
}
