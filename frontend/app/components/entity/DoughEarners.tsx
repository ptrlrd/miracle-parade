import { Fragment } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { HTML_LANG, type Locale } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import type { GradeRange } from "@/lib/dough-earners";
import type { CreatureGroup } from "@/lib/islet-creatures";
import { SEASON_GUIDE_HOME } from "@/lib/retired-tables";
import { CreatureRows } from "./FactRows";
import { SubHeading } from "./sections";

export function DoughEarners({
  groups,
  crops,
  tracks,
}: {
  groups: readonly CreatureGroup[];
  crops: readonly GradeRange[];
  tracks: readonly string[];
}) {
  const locale = useLocale() as Locale;
  const t = useTranslations("detail");
  const format = useSiteFormatter();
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
          {t("cropRanges", {
            ranges: crops
              .map((each) =>
                t("cropRange", { grade: each.grade, low: format.number(each.low), high: format.number(each.high) }),
              )
              .join(", "),
          })}
        </p>
      )}
      {tracks.length > 0 && (
        <p className="mt-3 max-w-measure">
          {t.rich("doughTracks", {
            names: new Intl.ListFormat(HTML_LANG[locale], { type: "conjunction" }).format(tracks),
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
