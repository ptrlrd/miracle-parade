import { BrowsePage, browseMetadata } from "@/app/components/browse/BrowsePage";

export const generateMetadata = () => browseMetadata("starsea");

export default function StarseaPage() {
  return <BrowsePage segment="starsea" />;
}
