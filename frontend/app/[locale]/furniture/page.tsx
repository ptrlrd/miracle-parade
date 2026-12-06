import { BrowsePage, browseMetadata } from "@/app/components/browse/BrowsePage";

export const generateMetadata = () => browseMetadata("furniture");

export default function FurniturePage() {
  return <BrowsePage segment="furniture" />;
}
