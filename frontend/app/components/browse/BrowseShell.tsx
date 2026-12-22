import { getTranslations } from "next-intl/server";
import { PageBand, PageBody } from "@/app/components/shell/PageBand";
import { SECTION_CLASS } from "@/app/components/ui";
import { sectionTitleKey, type RouteSegment } from "@/lib/entity-links";

export async function BrowseShell({ segment }: { segment: RouteSegment }) {
  const t = await getTranslations();
  return (
    <>
      <PageBand
        tone={SECTION_CLASS[segment]}
        title={t(sectionTitleKey(segment))}
        lead={t(`browse.directories.${segment}.intro`)}
      />
      <PageBody>
        <div aria-hidden className="min-h-svh rounded-ctl bg-panel motion-safe:animate-pulse" />
      </PageBody>
    </>
  );
}
