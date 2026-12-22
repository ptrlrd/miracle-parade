import { BrowsePage, browseMetadata } from "@/app/components/browse/BrowsePage";
import { FurnitureDyeing } from "@/app/components/browse/FurnitureDyeing";
import { GroundDecals } from "@/app/components/browse/GroundDecals";
import { RulesJump } from "@/app/components/browse/RulesJump";

export const generateMetadata = () => browseMetadata("furniture");

export default function FurniturePage() {
  return (
    <BrowsePage
      segment="furniture"
      showcase={<RulesJump keys={["dyeing", "groundDecals"]} />}
      below={
        <div className="flex flex-col gap-3">
          <FurnitureDyeing />
          <GroundDecals />
        </div>
      }
    />
  );
}
