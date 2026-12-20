import { getTranslations } from "next-intl/server";
import { TitleMark } from "@/app/components/icons/ArtMark";
import { SECTION_CLASS } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import { sectionTitleKey, type RouteSegment } from "@/lib/entity-links";

export async function BrowseShell({ segment }: { segment: RouteSegment }) {
  const t = await getTranslations();
  return (
    <div className="container-page pt-5 sm:pt-8">
      <div className={cn("sheet flex flex-col gap-4 p-3.5 sm:p-[1.625rem]", SECTION_CLASS[segment])}>
        <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <TitleMark name={segment} />
              <h1>{t(sectionTitleKey(segment))}</h1>
            </div>
            <p className="mt-2 max-w-measure text-small sm:text-base">
              {t(`browse.directories.${segment}.intro`)}
            </p>
          </div>
        </header>
        <div aria-hidden className="min-h-svh rounded-ctl bg-panel motion-safe:animate-pulse" />
      </div>
    </div>
  );
}
