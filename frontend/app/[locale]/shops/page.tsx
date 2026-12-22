import { FragmentForward } from "@/app/components/data/FragmentForward";
import { BrowsePage, browseMetadata } from "@/app/components/browse/BrowsePage";

export const generateMetadata = () => browseMetadata("shops");

export default function ShopsPage() {
  return (
    <>
      <BrowsePage segment="shops" />
      <FragmentForward landing="/shops" />
    </>
  );
}
