import { Fragment } from "react";
import { useTranslations } from "next-intl";
import type { Voice } from "@/i18n/voices";
import { Link } from "@/i18n/navigation";
import type { GradeRange } from "@/lib/dough-earners";
import type { CreatureGroup } from "@/lib/islet-creatures";
import { SEASON_GUIDE_HOME } from "@/lib/retired-tables";
import { CreatureRows } from "./FactRows";
import { SubHeading } from "./sections";

export function DoughEarners({
  groups,
  crops,
  cropVoice,
  tracks,
  trackVoice,
}: {
  groups: readonly CreatureGroup[];
  crops: readonly GradeRange[];
  cropVoice: Voice;
  tracks: readonly string[];
  trackVoice: Voice;
}) {
  const t = useTranslations("detail");
  const { format } = cropVoice;
  return (
    <>
      {groups.map((group) => (
        <Fragment key={group.category}>
          <SubHeading>{t(`featuredGroup.${group.category}`)}</SubHeading>
          <CreatureRows rows={group.rows} />
        </Fragment>
      ))}
      {crops.length > 0 && (
        <p className="mt-5 max-w-measure">
          {cropVoice.t("detail.cropRanges", {
            ranges: crops
              .map((each) =>
                cropVoice.t("detail.cropRange", { grade: each.grade, low: format.number(each.low), high: format.number(each.high) }),
              )
              .join(", "),
          })}
        </p>
      )}
      {tracks.length > 0 && (
        <p className="prose-links mt-3 max-w-measure">
          {trackVoice.t.rich("detail.doughTracks", {
            names: trackVoice.list(tracks),
            link: (chunks) => (
              <Link href={SEASON_GUIDE_HOME} className="link tap">
                {chunks}
              </Link>
            ),
          })}
        </p>
      )}
    </>
  );
}
