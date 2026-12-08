import { BrowsePage, browseMetadata } from "@/app/components/browse/BrowsePage";

export const generateMetadata = () => browseMetadata("furniture-sets");

export default function FurnitureSetsPage() {
  return <BrowsePage segment="furniture-sets" />;
}
