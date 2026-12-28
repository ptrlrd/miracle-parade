"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ViewToggle } from "@/app/components/browse/ViewToggle";
import type { BrowseViewMode } from "@/app/components/browse/types";
import { ConditionControls, usePlanetConditions } from "@/app/components/home/conditions";
import { hourLabel, type TodayEntry } from "@/app/components/home/today";
import { Button, IconTile, LeafHeading, MarkGlyph, Select, Tag, chipClasses } from "@/app/components/ui";
import { HTML_LANG } from "@/i18n/locales";
import { Link } from "@/i18n/navigation";
import {
  CATCH_GROUPS,
  CATCH_SORTS,
  alwaysOut,
  catchGroup,
  catchableNow,
  groupByPlaces,
  sortCatches,
  type Catch,
  type CatchEnd,
  type CatchGroup,
  type CatchSort,
} from "@/lib/catch-now";
import { cn } from "@/lib/cn";
import { entityHref } from "@/lib/entity-links";

const ANYWHERE = "";
const PREVIEW = 9;
const COUNT = "min-w-[3ch] text-start font-bold tabular-nums";

function Price({ value, format }: { value: number | null | undefined; format: Intl.NumberFormat }) {
  const c = useTranslations("catch");
  if (value === null || value === undefined) return null;
  const label = c("sellsFor", { price: format.format(value) });
  return (
    <span title={label} className="inline-flex items-center gap-1 font-extrabold text-ink tabular-nums">
      <MarkGlyph name="price" className="size-[13px]!" />
      <span aria-hidden>{format.format(value)}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

function EndTag({ end, label }: { end: CatchEnd; label: string }) {
  return (
    <Tag className={cn(end.kind !== "any" && "bg-tag-notice text-tag-notice-ink")}>{label}</Tag>
  );
}

export function CatchNow({ entries }: { entries: TodayEntry[] }) {
  const t = useTranslations();
  const c = useTranslations("catch");
  const lang = HTML_LANG[useLocale()];
  const state = usePlanetConditions();
  const [group, setGroup] = useState<CatchGroup | null>(null);
  const [place, setPlace] = useState(ANYWHERE);
  const [sort, setSort] = useState<CatchSort>("ends");
  const [view, setView] = useState<BrowseViewMode>("grid");
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const { conditions } = state;
  const collator = useMemo(() => new Intl.Collator(lang), [lang]);
  const numbers = useMemo(() => new Intl.NumberFormat(lang), [lang]);
  const list = useMemo(() => new Intl.ListFormat(lang, { type: "conjunction" }), [lang]);

  const all = useMemo(
    () => (conditions ? catchableNow(entries, conditions) : alwaysOut(entries)),
    [entries, conditions],
  );
  const places = useMemo(
    () => [...new Set(entries.flatMap((entry) => entry.rules.flatMap((rule) => rule.places)))],
    [entries],
  );
  const here = useMemo(
    () => (place === ANYWHERE ? all : all.filter((item) => item.places.includes(place))),
    [all, place],
  );
  const shown = useMemo(
    () => sortCatches(group ? here.filter((item) => item.group === group) : here, sort, collator),
    [here, group, sort, collator],
  );
  const groups = useMemo(() => groupByPlaces(shown, places), [shown, places]);
  const tracked = useMemo(
    () =>
      CATCH_GROUPS.filter((key) =>
        entries.some(
          (entry) =>
            catchGroup(entry) === key && entry.rules.some((rule) => rule.places.length > 0),
        ),
      ),
    [entries],
  );
  const counts = useMemo(() => {
    const tally: Record<CatchGroup, number> = {
      fish: 0,
      bug: 0,
      critter: 0,
      forage: 0,
    };
    for (const item of here) tally[item.group] += 1;
    return tally;
  }, [here]);

  const endLabel = (end: CatchEnd) => {
    if (end.kind === "hour") return c("until", { time: hourLabel(end.at) });
    if (end.kind === "weather") return c("untilWeather");
    if (end.kind === "season") return c("seasonOnly");
    return c("anyTime");
  };
  const groupTitle = (names: string[]) => {
    if (names.length === places.length && places.length > 1) return c("everywhere");
    if (names.length === 1) return c("onlyOn", { place: names[0] });
    return list.format(names);
  };
  const sortLabel: Record<CatchSort, string> = {
    ends: c("sortEnds"),
    price: c("sortPrice"),
    rarity: c("sortRarity"),
    name: t("browse.labels.sortName"),
  };

  const card = ({ entry, ends }: Catch) => (
    <li key={entry.art.id} className="min-w-0">
      <Link
        href={entityHref(entry)}
        className="panel flex h-full items-center gap-3 max-sm:min-h-14 max-sm:px-2.5! max-sm:py-1.5! motion-safe:transition-transform motion-safe:duration-150 motion-safe:hover:-translate-y-0.5"
      >
        <IconTile entity={entry.art} size="lg" className="max-sm:size-11" />
        <span className="min-w-0 flex-1">
          <span className="flex items-start justify-between gap-2">
            <span className="line-clamp-2 font-display text-lead leading-tight font-extrabold text-balance text-ink">
              {entry.name}
            </span>
            <span className="shrink-0 pt-0.5 text-small">
              <Price value={entry.price} format={numbers} />
            </span>
          </span>
          <span className="mt-1 flex flex-wrap gap-1 max-sm:mt-0.5">
            <EndTag end={ends} label={endLabel(ends)} />
          </span>
        </span>
      </Link>
    </li>
  );

  return (
    <div className="flex flex-col gap-4">
      <div>
        <ConditionControls state={state} />
      </div>
      <div className="flex flex-col gap-3 border-t border-line pt-4">
        <div className="flex flex-wrap items-start gap-2">
          <div className="flex flex-1 flex-wrap gap-1.5" role="group" aria-label={c("show")}>
            <button
              type="button"
              aria-pressed={group === null}
              onClick={() => setGroup(null)}
              className={chipClasses({ pressed: group === null, roomy: true })}
            >
              {c("all")}
              <span className={COUNT}>{here.length}</span>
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
                <span className={COUNT}>{counts[key]}</span>
              </button>
            ))}
          </div>
          <ViewToggle view={view} line={false} onChange={setView} />
        </div>
        <div className="grid grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap">
          <label className="flex min-w-0 items-center gap-2">
            <span className="sr-only sm:not-sr-only sm:text-small sm:text-muted">
              {t("browse.labels.where")}
            </span>
            <Select
              value={place}
              onChange={(event) => setPlace(event.target.value)}
              className="w-full sm:w-auto"
            >
              <option value={ANYWHERE}>{c("anywhere")}</option>
              {places.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </Select>
          </label>
          <label className="flex min-w-0 items-center gap-2">
            <span className="sr-only sm:not-sr-only sm:text-small sm:text-muted">
              {t("browse.sortLabel")}
            </span>
            <Select
              value={sort}
              onChange={(event) => setSort(event.target.value as CatchSort)}
              className="w-full sm:w-auto"
            >
              {CATCH_SORTS.map((key) => (
                <option key={key} value={key}>
                  {sortLabel[key]}
                </option>
              ))}
            </Select>
          </label>
        </div>
        <p className="text-fine text-muted">
          {sort === "ends" ? `${c("note")} ` : ""}
          {c("priceKey")}
        </p>
      </div>
      <div
        key={conditions === null ? "always-out" : "out-now"}
        aria-live="polite"
        aria-busy={conditions === null}
        className="min-h-[34rem]"
      >
        {shown.length === 0 ? (
          <div className="panel flex flex-col items-start gap-2 py-6">
            <p className="max-w-measure">{c("none")}</p>
            {(group !== null || place !== ANYWHERE) && (
              <Button
                variant="primary"
                className="mt-2"
                onClick={() => {
                  setGroup(null);
                  setPlace(ANYWHERE);
                }}
              >
                {t("browse.clearAll")}
              </Button>
            )}
          </div>
        ) : view === "list" ? (
          <div className="overflow-x-auto rounded-ctl">
            <table className="wiki-table">
              <thead>
                <tr>
                  <th scope="col">{t("browse.nameColumn")}</th>
                  <th scope="col" className="hidden md:table-cell">
                    {t("browse.labels.where")}
                  </th>
                  <th scope="col" className="max-sm:hidden">
                    {c("ends")}
                  </th>
                  <th scope="col" className="hidden text-right! md:table-cell">
                    {t("browse.labels.sellPrice")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map(({ entry, places: where, ends }) => (
                  <tr key={entry.art.id}>
                    <th scope="row" className="py-1! text-left font-semibold">
                      <Link
                        href={entityHref(entry)}
                        className="group/row flex min-h-9 items-center gap-2.5 rounded-[4px]"
                      >
                        <IconTile entity={entry.art} size="sm" />
                        <span className="min-w-0">
                          <span className="link block group-hover/row:underline">{entry.name}</span>
                          <span className="flex flex-wrap items-center gap-x-2 text-fine font-normal text-muted md:hidden">
                            <span>{list.format(where)}</span>
                            <Price value={entry.price} format={numbers} />
                          </span>
                          <span className="mt-1 flex sm:hidden">
                            <EndTag end={ends} label={endLabel(ends)} />
                          </span>
                        </span>
                      </Link>
                    </th>
                    <td className="hidden md:table-cell">{list.format(where)}</td>
                    <td className="whitespace-nowrap max-sm:hidden">
                      <EndTag end={ends} label={endLabel(ends)} />
                    </td>
                    <td className="hidden text-right whitespace-nowrap md:table-cell">
                      <Price value={entry.price} format={numbers} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="flex flex-col gap-6">
            {groups.length > 1 && place === ANYWHERE && (
              <nav aria-label={c("jumpLabel")}>
                <ul className="flex flex-wrap gap-x-4 gap-y-1 text-small">
                  {groups.map((each, at) => (
                    <li key={each.key}>
                      <a href={`#catch-${at}`} className="link inline-flex min-h-11 items-center gap-1 sm:min-h-8">
                        {groupTitle(each.places)}
                        <span className="text-muted tabular-nums">{each.items.length}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            )}
            {groups.map((each, at) => {
              const open = opened.has(each.key) || each.items.length <= PREVIEW + 1;
              return (
                <section
                  key={each.key}
                  id={`catch-${at}`}
                  aria-label={groupTitle(each.places)}
                  className="scroll-mt-[calc(var(--spacing-header)+1rem)]"
                >
                  <LeafHeading
                    title={groupTitle(each.places)}
                    count={each.items.length}
                  />
                  <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                    {(open ? each.items : each.items.slice(0, PREVIEW)).map(card)}
                  </ul>
                  {!open && (
                    <button
                      type="button"
                      onClick={() => setOpened((keys) => new Set(keys).add(each.key))}
                      className={cn(chipClasses({ roomy: true }), "mt-3")}
                    >
                      {c("showGroup", { count: each.items.length })}
                    </button>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
