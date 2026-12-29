import { Medal } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { Hyphenated } from "@/app/components/ui/Hyphenated";
import { Link } from "@/i18n/navigation";
import type { AchievementTier } from "@/lib/achievements";
import { cn } from "@/lib/cn";

export interface ShownAchievement {
  key: string;
  id?: string;
  name: string;
  nameHref?: string;
  goal: string;
  goalHref?: string;
  icon?: string;
  tiers: AchievementTier[];
  points: number;
}

export interface AchievementLabels {
  name: string;
  goal: string;
  count: string;
  points: string;
}

const COLUMNS =
  "md:grid-cols-[minmax(0,9rem)_minmax(0,1fr)_minmax(0,17rem)_4.75rem] lg:grid-cols-[minmax(0,17rem)_minmax(0,1fr)_minmax(0,24rem)_7rem]";

const TAP_LINK = "link max-sm:-my-3 max-sm:inline-block max-sm:min-w-11 max-sm:py-3";

function Points({ children, className }: { children: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 tabular-nums", className)}>
      <Medal aria-hidden className="size-[1em] flex-none" strokeWidth={2} />
      {children}
    </span>
  );
}

export function StepKey({ labels, className }: { labels: AchievementLabels; className?: string }) {
  return (
    <p aria-hidden className={cn("flex flex-wrap items-center gap-x-1.5 text-fine text-muted", className)}>
      <span className="font-bold">{labels.count}</span>
      <span>/</span>
      <Points>{labels.points}</Points>
    </p>
  );
}

function Steps({ tiers }: { tiers: AchievementTier[] }) {
  const t = useTranslations("achievements");
  const format = useFormatter();
  return (
    <ol className="grid grid-cols-5 gap-1">
      {tiers.map((tier) => {
        const count = format.number(tier.count);
        const points = format.number(tier.points);
        return (
          <li key={tier.tier} className="rounded-tag bg-ground-deep py-px text-center">
            <span className="sr-only">{t("tierLine", { tier: tier.tier, count, points })}</span>
            <span aria-hidden className="block text-small leading-[1.125rem] font-bold tabular-nums">
              {count}
            </span>
            <span aria-hidden className="flex justify-center">
              <Points className="text-micro leading-4 text-muted">{points}</Points>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function AchievementList({
  achievements,
  labels,
  stacked = false,
}: {
  achievements: ShownAchievement[];
  labels?: AchievementLabels;
  stacked?: boolean;
}) {
  const t = useTranslations("achievements");
  const format = useFormatter();
  const wide = !stacked;
  return (
    <div className={stacked ? "max-w-[35rem]" : undefined}>
      {labels && wide && (
        <div
          aria-hidden
          className={cn(
            "hidden gap-x-4 border-b-2 border-ink pb-2 text-fine font-extrabold text-muted md:grid",
            COLUMNS,
          )}
        >
          <span>{labels.name}</span>
          <span>{labels.goal}</span>
          <StepKey labels={labels} className="font-extrabold" />
          <span className="text-end">{t("totalPoints")}</span>
        </div>
      )}
      <ul>
        {achievements.map((achievement) => {
          const [only] = achievement.tiers;
          const strip = achievement.tiers.length > 1 || (only?.count ?? 1) > 1;
          return (
            <li
              key={achievement.key}
              id={achievement.id}
              className={cn(
                "grid scroll-mt-14 grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 border-b border-line py-1.5 target:bg-note",
                wide && "md:items-center md:gap-x-4 md:py-2.5",
                wide && COLUMNS,
              )}
            >
              <p className="min-w-0 text-lead leading-snug font-bold text-pretty break-words">
                {achievement.nameHref ? (
                  <Link href={achievement.nameHref} className={TAP_LINK}>
                    {achievement.name}
                  </Link>
                ) : (
                  <Hyphenated>{achievement.name}</Hyphenated>
                )}
              </p>
              <p className={cn("text-end text-small font-bold", wide && "md:order-last md:text-base")}>
                <span className="sr-only">{t("totalPoints")} </span>
                <Points>{format.number(achievement.points)}</Points>
              </p>
              <p className={cn("col-span-full flex min-w-0 items-center gap-1.5 text-small leading-5", wide && "md:col-span-1")}>
                {achievement.icon && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={achievement.icon}
                    alt=""
                    width={20}
                    height={20}
                    loading="lazy"
                    decoding="async"
                    className="size-5 flex-none object-contain"
                  />
                )}
                {achievement.goalHref ? (
                  <Link href={achievement.goalHref} className={cn(TAP_LINK, "min-w-0")}>
                    {achievement.goal}
                  </Link>
                ) : (
                  <span className="min-w-0">{achievement.goal}</span>
                )}
              </p>
              {strip ? (
                <div className={cn("col-span-full mt-1", wide && "md:col-span-1 md:mt-0")}>
                  <Steps tiers={achievement.tiers} />
                </div>
              ) : (
                wide && <span aria-hidden className="hidden md:block" />
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
