import { FragmentForward } from "@/app/components/data/FragmentForward";
import { ArchibooRules } from "@/app/components/browse/ArchibooRules";
import { BrowsePage, browseMetadata } from "@/app/components/browse/BrowsePage";
import { RulesJump } from "@/app/components/browse/RulesJump";

export const generateMetadata = () => browseMetadata("currencies");

export default function CurrenciesPage() {
  return (
    <>
      <BrowsePage segment="currencies" showcase={<RulesJump keys={["archiboos"]} />} below={<ArchibooRules />} />
      <FragmentForward landing="/currencies" />
    </>
  );
}
