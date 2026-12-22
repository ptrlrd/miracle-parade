import { BrowsePage, browseMetadata } from "@/app/components/browse/BrowsePage";
import { NeighborPlannerPanel } from "@/app/components/neighbors/NeighborPlannerPanel";
import { NeighborJumpBar, NeighborRules } from "@/app/components/neighbors/NeighborRules";

export const generateMetadata = () => browseMetadata("neighbors");

export default function NeighborsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <BrowsePage segment="neighbors" jump={<NeighborJumpBar />} showcase={<NeighborPlannerPanel searchParams={searchParams} />} below={<NeighborRules />} />;
}
