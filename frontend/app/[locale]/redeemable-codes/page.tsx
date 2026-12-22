import { withMessages } from "@/app/components/shell/withMessages";
import { PageSkeleton } from "@/app/components/shell/PageSkeleton";
import { ContentBoundary } from "@/app/components/server/ContentBoundary";
import { INLINE_CONTENT } from "@/lib/inline-content";
import type { Metadata } from "next";
import { GuideArticle, guideMetadata } from "@/app/components/guides/GuideArticle";
import { REDEEM_GUIDE_SLUG } from "@/lib/redeem-codes";

export const generateMetadata = (): Promise<Metadata> => guideMetadata(REDEEM_GUIDE_SLUG);

function RedeemableCodesPage() {
  return (
    <ContentBoundary inline={INLINE_CONTENT} fallback={<PageSkeleton />}>
      <GuideArticle slug={REDEEM_GUIDE_SLUG} />
    </ContentBoundary>
  );
}

export default withMessages(["codes"], RedeemableCodesPage);
