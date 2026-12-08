"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { ConditionControls, usePlanetConditions } from "@/app/components/home/conditions";
import {
  hourLabel,
  ruleMatches,
  type PlanetConditions,
  type TodayEntry,
  type TodayRule,
} from "@/app/components/home/today";
import { IconTile, Tag, chipClasses } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { entityHref } from "@/lib/entity-links";

const GROUPS = ["fish", "bug", "critter", "forage"] as const;
type Group = (typeof GROUPS)[number];

function groupOf(entry: TodayEntry): Group {
  if (entry.kind !== "critter") return "forage";
  return entry.art.category === "fish" || entry.art.category === "bug" ? entry.art.category : "critter";
}

interface Catch {
  entry: TodayEntry;
  group: Group;
  places: string[];
  windows: TodayRule[];
}

function catchable(entries: readonly TodayEntry[], now: PlanetConditions): Catch[] {
  const found: Catch[] = [];
  for (const entry of entries) {
    const open = entry.rules.filter((rule) => rule.places.length > 0 && ruleMatches(rule, now));
    if (open.length === 0) continue;
    found.push({
      entry,
      group: groupOf(entry),
      places: [...new Set(open.flatMap((rule) => rule.places))],
      windows: open.filter(
        (rule) => rule.hours?.length || rule.seasons?.length || rule.weather?.length,
      ),
    });
  }
  return found.sort(
    (a, b) =>
      Number(b.windows.length > 0) - Number(a.windows.length > 0) ||
      (b.entry.rarity ?? 0) - (a.entry.rarity ?? 0) ||
      a.entry.catalogNo - b.entry.catalogNo,
  );
}

export function CatchNow({ entries }: { entries: TodayEntry[] }) {
  const t = useTranslations();
  const c = useTranslations("catch");
  const state = usePlanetConditions();
  const [group, setGroup] = useState<Group | null>(null);
  const { conditions } = state;
  const all = useMemo(() => (conditions ? catchable(entries, conditions) : []), [entries, conditions]);
  const shown = group ? all.filter((item) => item.group === group) : all;
  const tracked = useMemo(
    () =>
      GROUPS.filter((key) =>
        entries.some(
          (entry) => groupOf(entry) === key && entry.rules.some((rule) => rule.places.length > 0),
        ),
      ),
    [entries],
  );
  const counts = useMemo(() => {
    const tally: Record<Group, number> = { fish: 0, bug: 0, critter: 0, forage: 0 };
    for (const item of all) tally[item.group] += 1;
    return tally;
  }, [all]);

  const windowText = (rule: TodayRule) =>
    [
      rule.hours?.map(([from, to]) => `${hourLabel(from)}–${hourLabel(to)}`).join(", "),
      rule.seasons?.map((season) => t(`season.${season}`)).join(", "),
      rule.weather?.map((weather) => t(`weather.${weather}`)).join(", "),
    ]
      .filter(Boolean)
      .join(" · ");

  return (
    <div className="flex flex-col gap-4">
      <div>
        <ConditionControls state={state} />
      </div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={c("show")}>
        <button
          type="button"
          aria-pressed={group === null}
          onClick={() => setGroup(null)}
          className={chipClasses({ pressed: group === null, roomy: true })}
        >
          {c("all")}
          <span className="font-bold opacity-80">{all.length}</span>
        </button>
        {tracked.map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={group === key}
            onClick={() => setGroup(key)}
            className={chipClasses({ pressed: group === key, roomy: true })}
          >
            {c(`groups.${key}`)}
            <span className="font-bold opacity-80">{counts[key]}</span>
          </button>
        ))}
      </div>
      <div aria-live="polite" aria-busy={conditions === null}>
        {conditions === null ? (
          <p className="text-small text-muted">{t("home.loading")}</p>
        ) : shown.length === 0 ? (
          <p className="text-small">{c("none")}</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map(({ entry, places, windows }) => (
              <li key={entry.art.id} className="min-w-0">
                <Link
                  href={entityHref(entry)}
                  className="panel flex h-full items-center gap-3 transition-transform duration-150 hover:-translate-y-0.5"
                >
                  <IconTile entity={entry.art} size="lg" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-display text-lead font-extrabold text-ink">
                      {entry.name}
                    </span>
                    <span className="block truncate text-fine text-muted">{places.join(", ")}</span>
                    <span className="mt-1 flex flex-wrap gap-1">
                      {windows.length > 0 ? (
                        windows.slice(0, 2).map((rule, index) => (
                          <Tag key={index} className="bg-tag-notice text-tag-notice-ink">
                            {windowText(rule)}
                          </Tag>
                        ))
                      ) : (
                        <Tag>{c("anyTime")}</Tag>
                      )}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="text-fine text-muted">{c("note")}</p>
    </div>
  );
}
