import { BannerShowcase } from "@/app/components/browse/BannerShowcase";
import { BrowsePage, browseMetadata } from "@/app/components/browse/BrowsePage";

export const generateMetadata = () => browseMetadata("starsea-call");

export default function StarseaCallPage() {
  return <BrowsePage segment="starsea-call" showcase={<BannerShowcase />} />;
}
