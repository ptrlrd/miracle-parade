"use client";

import { Fragment, useMemo, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { IconTile } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { entityHref } from "@/lib/entity-links";
import { useVisitorClock } from "./clock";
import { birthdayDate, birthdayOutlook, type TodayNeighbor } from "./today";

export default function NextBirthday({ neighbors }: { neighbors: TodayNeighbor[] }) {
  const hs = useTranslations("home");
  const hi = useTranslations("homeIntro");
  const format = useSiteFormatter();
  const today = useVisitorClock();
  const upcoming = useMemo(
    () => (today ? birthdayOutlook(neighbors, today, 366).soon : null),
    [neighbors, today],
  );

  if (!upcoming)
    return (
      <p className="min-h-16 text-fine text-muted">
        {hi.rich("birthdayPending", {
          link: (chunks: ReactNode) => (
            <Link href="/calendar" className="link">
              {chunks}
            </Link>
          ),
        })}
      </p>
    );
  if (upcoming.length === 0) return <p>{hs("noBirthdays")}</p>;

  const dayMonth = (birthday: TodayNeighbor["birthday"]) =>
    format.dateTime(birthdayDate(birthday), { month: "long", day: "numeric", timeZone: "UTC" });
  const whenLabel = (days: number) =>
    days === 0 ? hs("birthdayToday") : days === 1 ? hs("birthdayTomorrow") : hs("birthdayIn", { days });
  const [{ neighbor, days }, then] = upcoming;
  const href = (n: TodayNeighbor) => entityHref({ kind: "neighbor", slug: n.slug });

  return (
    <>
      <div className="flex items-center gap-3">
        <IconTile entity={neighbor.art} size="lg" className="size-16" />
        <div className="min-w-0 text-small leading-snug">
          <Link href={href(neighbor)} className="link font-display text-headline leading-tight font-extrabold">
            {neighbor.name}
          </Link>
          <p>
            {dayMonth(neighbor.birthday)}
            <span aria-hidden> · </span>
            <span className={days === 0 ? "font-extrabold" : undefined}>{whenLabel(days)}</span>
          </p>
          {neighbor.loves.length > 0 && (
            <p className="text-fine">
              {hs("loves")}{" "}
              {neighbor.loves.map((gift, index) => (
                <Fragment key={gift.href}>
                  {index > 0 && ", "}
                  <Link href={gift.href} className="link">
                    {gift.name}
                  </Link>
                </Fragment>
              ))}
            </p>
          )}
        </div>
      </div>
      {then && then.neighbor !== neighbor && (
        <p className="mt-3 border-t-2 border-dashed border-line pt-2.5 text-fine text-muted">
          {hs.rich("birthdayThen", {
            name: then.neighbor.name,
            date: dayMonth(then.neighbor.birthday),
            link: (chunks: ReactNode) => (
              <Link href={href(then.neighbor)} className="link">
                {chunks}
              </Link>
            ),
          })}
        </p>
      )}
    </>
  );
}
