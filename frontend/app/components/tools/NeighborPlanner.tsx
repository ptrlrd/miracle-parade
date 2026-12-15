"use client";

import { Suspense, useMemo, useState } from "react";
import { Bug, ChevronDown, Fish, Gem, Shell, Sprout, Trees, type LucideIcon } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { IconTile, LeafHeading, Segmented, chipClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import type { ArtSource } from "@/lib/placeholder-art";

export type PlannerRating = "expert" | "enthusiast" | "weak";

export interface PlannerThing {
  name: string;
  href?: string;
  art?: ArtSource;
}

export interface PlannerTalent {
  level: number;
  name: string;
  does: string;
}

export interface PlannerNeighbor extends PlannerThing {
  id: string;
  galaxy: { key: string; name: string } | null;
  ratings: Partial<Record<string, PlannerRating>>;
  talents: PlannerTalent[];
}

const SKILL_ICON: Record<string, LucideIcon> = {
  mining: Gem,
  woodcutting: Trees,
  fishing: Fish,
  "bug-catching": Bug,
  beachcombing: Shell,
  harvesting: Sprout,
};
const RANK: Record<PlannerRating | "none", number> = { expert: 0, enthusiast: 1, weak: 2, none: 3 };
const ORDER: PlannerRating[] = ["expert", "enthusiast", "weak"];

function Name({ thing, className }: { thing: PlannerThing; className?: string }) {
  return thing.href ? (
    <Link href={thing.href} className={cn("link", className)}>
      {thing.name}
    </Link>
  ) : (
    <span className={className}>{thing.name}</span>
  );
}

function Level({ level }: { level: number }) {
  const t = useTranslations("neighborPlanner");
  return (
    <span className="inline-flex min-w-11 flex-none items-center justify-center rounded-full bg-section-bright px-2 py-0.5 text-fine font-extrabold text-ink tabular-nums">
      {t("level", { level })}
    </span>
  );
}

function SkillPill({
  label,
  skill,
  rating,
  picked,
}: {
  label: string;
  skill: string;
  rating: PlannerRating;
  picked: boolean;
}) {
  const Glyph = SKILL_ICON[skill];
  return (
    <li
      className={cn(
        "inline-flex items-center gap-1 rounded-full border-2 px-2 py-0.5 text-fine font-extrabold",
        rating === "expert" && "border-section bg-section-bright text-ink",
        rating === "enthusiast" && "border-line-strong bg-chip text-ink",
        rating === "weak" && "border-dashed border-line bg-paper text-muted",
        picked && "shadow-[0_3px_0_var(--color-section)]",
      )}
    >
      {Glyph && <Glyph aria-hidden className="size-3.5" strokeWidth={2.4} />}
      {label}
    </li>
  );
}

function People({ label, people }: { label: string; people: PlannerNeighbor[] }) {
  if (people.length === 0) return null;
  return (
    <div>
      <h3 className="text-fine font-extrabold text-muted">{label}</h3>
      <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-2 text-small font-bold">
        {people.map((person) => (
          <li key={person.id} className="inline-flex items-center gap-1.5">
            {person.art && <IconTile entity={person.art} size="xs" />}
            <Name thing={person} />
          </li>
        ))}
      </ul>
    </div>
  );
}

interface PlannerProps {
  neighbors: PlannerNeighbor[];
  skills: { key: string; label: string }[];
  ratingLabels: Partial<Record<PlannerRating, string>>;
  galaxies: { key: string; name: string }[];
  isletsBySkill: Record<string, PlannerThing[]>;
  shared: PlannerTalent[];
}

export function NeighborPlanner(props: PlannerProps) {
  return (
    <Suspense fallback={<PlannerView {...props} asked={null} />}>
      <PlannerFromLink {...props} />
    </Suspense>
  );
}

function PlannerFromLink(props: PlannerProps) {
  return <PlannerView {...props} asked={useSearchParams().get("skill")} />;
}

function PlannerView({
  neighbors,
  skills,
  ratingLabels,
  galaxies,
  isletsBySkill,
  shared,
  asked,
}: PlannerProps & { asked: string | null }) {
  const t = useTranslations("neighborPlanner");
  const [chosen, setSkill] = useState<string | null | undefined>(undefined);
  const linked = asked && skills.some((entry) => entry.key === asked) ? asked : null;
  const skill = chosen === undefined ? linked : chosen;
  const [galaxy, setGalaxy] = useState<string | null>(null);
  const skillLabel = (key: string) => skills.find((entry) => entry.key === key)?.label ?? key;
  const picked = skill ? skillLabel(skill) : "";

  const inGalaxy = useMemo(
    () => neighbors.filter((person) => !galaxy || person.galaxy?.key === galaxy),
    [neighbors, galaxy],
  );
  const shown = useMemo(() => {
    if (!skill) return inGalaxy;
    return inGalaxy
      .filter((person) => person.ratings[skill] !== undefined)
      .sort((a, b) => RANK[a.ratings[skill] ?? "none"] - RANK[b.ratings[skill] ?? "none"]);
  }, [inGalaxy, skill]);
  const without = skill ? inGalaxy.filter((person) => person.ratings[skill] === undefined) : [];
  const withRating = (rating: PlannerRating) =>
    skill ? shown.filter((person) => person.ratings[skill] === rating) : [];
  const islets = skill ? (isletsBySkill[skill] ?? []) : [];

  return (
    <div className="flex flex-col gap-5">
      <div className="panel flex flex-col gap-3.5">
        <fieldset className="min-w-0">
          <legend className="text-small font-extrabold">{t("gathering")}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {[{ key: null, label: t("anySkill") }, ...skills].map((entry) => {
              const Glyph = entry.key ? SKILL_ICON[entry.key] : undefined;
              const on = skill === entry.key;
              return (
                <label
                  key={entry.key ?? "any"}
                  className={cn(
                    chipClasses({ pressed: on, roomy: true }),
                    "has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus",
                  )}
                >
                  <input
                    type="radio"
                    name="planner-skill"
                    checked={on}
                    onChange={() => setSkill(entry.key)}
                    className="sr-only"
                  />
                  {Glyph && <Glyph aria-hidden className="size-4" strokeWidth={2.4} />}
                  {entry.label}
                </label>
              );
            })}
          </div>
        </fieldset>
        {galaxies.length > 0 && (
          <div className="flex flex-col gap-2">
            <p aria-hidden className="text-small font-extrabold">
              {t("galaxy")}
            </p>
            <Segmented
              legend={t("galaxy")}
              value={galaxy ?? ""}
              onChange={(next) => setGalaxy(next || null)}
              options={[
                { value: "", label: t("allGalaxies") },
                ...galaxies.map((entry) => ({ value: entry.key, label: entry.name })),
              ]}
              className="sm:w-fit"
            />
          </div>
        )}
      </div>

      {skill && (
        <section
          aria-live="polite"
          className="grid gap-4 rounded-ctl border-2 border-section bg-paper p-3.5 sm:grid-cols-3 sm:p-4"
        >
          <div className="flex flex-col gap-3 sm:col-span-2">
            <People
              label={t("best", { skill: picked, rating: ratingLabels.expert ?? "" })}
              people={withRating("expert")}
            />
            {withRating("expert").length === 0 && withRating("enthusiast").length > 0 && (
              <p className="text-small font-bold">{t("noExpert", { skill: picked, rating: ratingLabels.expert ?? "" })}</p>
            )}
            <People
              label={t("good", { skill: picked, rating: ratingLabels.enthusiast ?? "" })}
              people={withRating("enthusiast")}
            />
            <People label={t("avoid", { skill: picked })} people={withRating("weak")} />
            {withRating("expert").length + withRating("enthusiast").length === 0 && (
              <p className="text-small text-muted">{t("nobody", { skill: picked })}</p>
            )}
          </div>
          <div>
            <h3 className="text-fine font-extrabold text-muted">{t("islets", { skill: picked })}</h3>
            {islets.length > 0 ? (
              <ul className="mt-1.5 flex flex-col gap-1 text-small font-bold">
                {islets.map((islet) => (
                  <li key={islet.name}>
                    <Name thing={islet} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1.5 text-small text-muted">{t("noIslets", { skill: picked })}</p>
            )}
          </div>
        </section>
      )}

      <ul className="flex flex-col divide-y-2 divide-dashed divide-line rounded-ctl border-2 border-line bg-paper">
        {shown.map((person) => {
          const rated = ORDER.flatMap((rating) =>
            skills
              .filter((entry) => person.ratings[entry.key] === rating)
              .map((entry) => ({ ...entry, rating })),
          ).sort((a, b) => Number(b.key === skill) - Number(a.key === skill));
          return (
            <li
              key={person.id}
              className="grid gap-3 p-3.5 sm:grid-cols-[13rem_minmax(0,1fr)_minmax(0,1.2fr)] sm:gap-5 sm:p-4"
            >
              <div className="flex items-center gap-2.5">
                {person.art && <IconTile entity={person.art} size="sm" />}
                <div className="min-w-0">
                  <Name thing={person} className="font-display text-subhead font-extrabold" />
                  {person.galaxy && <p className="text-fine text-muted">{person.galaxy.name}</p>}
                </div>
              </div>
              <div className="min-w-0">
                <h3 className="sr-only">{t("skills")}</h3>
                <ul className="flex flex-wrap gap-1.5">
                  {rated.map((entry) => (
                    <SkillPill
                      key={entry.key}
                      skill={entry.key}
                      label={
                        ratingLabels[entry.rating]
                          ? `${entry.label} · ${ratingLabels[entry.rating]}`
                          : entry.label
                      }
                      rating={entry.rating}
                      picked={entry.key === skill}
                    />
                  ))}
                </ul>
              </div>
              <div className="min-w-0">
                <h3 className="text-fine font-extrabold text-muted">{t("talents")}</h3>
                {person.talents.length > 0 ? (
                  <ul className="mt-1.5 flex flex-col gap-2">
                    {person.talents.map((talent) => (
                      <li key={`${talent.level}-${talent.name}`} className="flex items-start gap-2">
                        <Level level={talent.level} />
                        <span className="min-w-0">
                          <span className="block text-small font-bold">{talent.name}</span>
                          <span className="block text-fine text-muted">{talent.does}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1.5 text-small text-muted">{t("noTalents")}</p>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      {without.length > 0 && (
        <details className="group rounded-ctl border-2 border-line bg-paper">
          <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-3.5 font-extrabold [&::-webkit-details-marker]:hidden">
            <ChevronDown
              aria-hidden
              className="size-4 flex-none transition-transform duration-150 group-open:rotate-180"
              strokeWidth={3}
            />
            {t("without", { count: without.length, skill: picked })}
          </summary>
          <ul className="flex flex-wrap gap-x-4 gap-y-2 border-t-2 border-dashed border-line p-3.5 text-small font-bold">
            {without.map((person) => (
              <li key={person.id} className="inline-flex items-center gap-1.5">
                {person.art && <IconTile entity={person.art} size="xs" />}
                <Name thing={person} />
              </li>
            ))}
          </ul>
        </details>
      )}

      {shared.length > 0 && (
        <section aria-labelledby="planner-shared">
          <LeafHeading id="planner-shared" title={t("everyone")} tone="neighbors" variant="article" />
          <p className="mt-1 max-w-measure text-small text-muted">{t("everyoneLead")}</p>
          <ol className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {shared.map((talent) => (
              <li key={`${talent.level}-${talent.name}`} className="flex items-start gap-2">
                <Level level={talent.level} />
                <span className="min-w-0">
                  <span className="block text-small font-bold">{talent.name}</span>
                  <span className="block text-fine text-muted">{talent.does}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}
