import { browseMetadata } from "@/app/components/browse/BrowsePage";
import { ContentBoundary } from "@/app/components/server/ContentBoundary";
import { StarseaCallContent, StarseaCallShell } from "@/app/components/starsea/StarseaCallPage";
import { INLINE_BROWSE } from "@/lib/inline-content";

export const generateMetadata = () => browseMetadata("starsea-call");

export default function StarseaCallPage() {
  return (
    <ContentBoundary inline={INLINE_BROWSE} fallback={<StarseaCallShell />}>
      <StarseaCallContent />
    </ContentBoundary>
  );
}
