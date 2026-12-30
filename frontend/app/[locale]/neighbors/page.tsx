import { ContentBoundary } from "@/app/components/server/ContentBoundary";
import { BrowsePage, browseMetadata } from "@/app/components/browse/BrowsePage";
import { BrowseShell } from "@/app/components/browse/BrowseShell";
import { GiftPlanNote } from "@/app/components/gift-plan/GiftPlanNote";
import { GiftPlanPanel } from "@/app/components/gift-plan/GiftPlanPanel";
import { NeighborPlannerPanel } from "@/app/components/neighbors/NeighborPlannerPanel";
import { NeighborJumpBar, NeighborRules } from "@/app/components/neighbors/NeighborRules";
import { PageMessages } from "@/app/components/shell/PageMessages";
import { GIFT_PLAN_MODE } from "@/lib/gift-plan";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export const generateMetadata = () => browseMetadata("neighbors");

async function Neighbors({ searchParams }: Props) {
  await searchParams;
  return (
    <PageMessages names={["giftPlan"]}>
      <BrowsePage
        segment="neighbors"
        jump={<NeighborJumpBar />}
        mode={{ ...GIFT_PLAN_MODE, panel: <GiftPlanPanel /> }}
        showcase={
          <>
            <GiftPlanNote />
            <NeighborPlannerPanel searchParams={searchParams} />
          </>
        }
        below={<NeighborRules />}
      />
    </PageMessages>
  );
}

export default function NeighborsPage({ searchParams }: Props) {
  return (
    <ContentBoundary fallback={<BrowseShell segment="neighbors" />}>
      <Neighbors searchParams={searchParams} />
    </ContentBoundary>
  );
}
