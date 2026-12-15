import { BannerShowcase, showcasesEveryBanner } from "@/app/components/browse/BannerShowcase";
import { BrowsePage, browseMetadata } from "@/app/components/browse/BrowsePage";

export const generateMetadata = () => browseMetadata("starsea-call");

export default async function StarseaCallPage() {
  return (
    <BrowsePage
      segment="starsea-call"
      showcase={<BannerShowcase />}
      showcaseOnly={await showcasesEveryBanner()}
    />
  );
}
