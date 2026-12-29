import { browseMetadata } from "@/app/components/browse/BrowsePage";
import { ContentBoundary } from "@/app/components/server/ContentBoundary";
import { StarseaCallContent, StarseaCallShell } from "@/app/components/starsea/StarseaCallPage";

export const generateMetadata = () => browseMetadata("starsea-call");

export default function StarseaCallPage() {
  return (
    <ContentBoundary fallback={<StarseaCallShell />}>
      <StarseaCallContent />
    </ContentBoundary>
  );
}
