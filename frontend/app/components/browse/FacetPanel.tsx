"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useCanTrack } from "@/app/components/account/tracking";
import { hourLabel } from "@/app/components/home/today";
import { ServerTime } from "@/app/components/server/ServerTime";
import { Button, chipClasses, MarkGlyph, Rarity, Select } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import { UNFOUND_SEGMENTS } from "@/lib/entity-links";
import { CheckIcon, ChevronIcon, CloseIcon } from "./icons";
import { FOUND_LABEL, HOUR_NOW, offeredFoundChoices, offeredOptions, resolveHour, secondaryFilterCount } from "./state";
import type { BrowseConfig, BrowseOption, BrowseState, FoundChoice, HourFilter } from "./types";

const VISIBLE_OPTIONS = 8;
const DAY_HOURS = Array.from({ length: 24 }, (_, hour) => hour);

export interface FacetPanelProps {
  config: BrowseConfig;
  state: BrowseState;
  counts: Record<string, Record<string, number>>;
  onToggle: (facet: string, value: string) => void;
  onFound: (value: FoundChoice) => void;
  onHour: (hour: HourFilter) => void;
  clockHour: number | null;
  onClearFacet: (facet: string) => void;
  onClearAll: () => void;
  filtered: boolean;
  layout: "band" | "sheet";
  idPrefix: string;
}

function Chip({
  pressed,
  count,
  roomy,
  onClick,
  children,
}: {
  pressed: boolean;
  count: number | undefined;
  roomy: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  const empty = !pressed && count === 0;
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-disabled={empty || undefined}
      onClick={onClick}
      className={cn(chipClasses({ pressed, roomy }), empty && "border-line text-muted! opacity-60")}
    >
      {pressed && <CheckIcon width="12" height="12" strokeWidth="2.4" />}
      {children}
      {count !== undefined && (
        <span className={cn("text-micro font-bold tabular-nums", !pressed && "text-muted")}>{count}</span>
      )}
    </button>
  );
}

function OptionLabel({ option }: { option: BrowseOption }) {
  if (option.rarity !== undefined) return <Rarity rarity={option.rarity} className="text-current!" />;
  return (
    <>
      {option.glyph && <MarkGlyph name={option.glyph} className="size-[0.9375rem]!" />}
      <span>{option.label}</span>
    </>
  );
}

function Group({
  id,
  label,
  layout,
  picked,
  onClear,
  hiddenCount,
  expanded,
  onExpand,
  children,
}: {
  id: string;
  label: string;
  layout: "band" | "sheet";
  picked: number;
  onClear: () => void;
  hiddenCount: number;
  expanded: boolean;
  onExpand: () => void;
  children: ReactNode;
}) {
  const bs = useTranslations("browse");
  const sheet = layout === "sheet";
  return (
    <div
      role="group"
      aria-labelledby={id}
      className={sheet ? "flex flex-col gap-2" : "flex items-start gap-3"}
    >
      <div className={cn("flex items-center justify-between gap-2", !sheet && "w-[5.25rem] shrink-0 pt-1.5")}>
        <div id={id} className={cn("font-display font-extrabold text-ink", sheet ? "text-base" : "text-small leading-tight")}>
          {label}
        </div>
        {sheet && picked > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="link min-h-8 cursor-pointer px-1 text-fine"
          >
            {bs("clearGroup")}
            <span className="sr-only"> {label}</span>
          </button>
        )}
      </div>
      <div className={cn("flex min-w-0 flex-1 flex-wrap items-center", sheet ? "gap-2" : "gap-1.5")}>
        {children}
        {(hiddenCount > 0 || expanded) && (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={onExpand}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1 rounded-ctl px-2.5 font-extrabold text-ink hover:bg-panel-edge",
              sheet ? "min-h-10 text-small" : "min-h-8 text-fine",
            )}
          >
            {expanded ? bs("fewerOptions") : bs("moreOptions", { count: hiddenCount })}
            <ChevronIcon width="12" height="12" className={expanded ? "rotate-180" : undefined} />
          </button>
        )}
      </div>
    </div>
  );
}

export function FacetPanel({
  config,
  state,
  counts,
  onToggle,
  onFound,
  onHour,
  clockHour,
  onClearFacet,
  onClearAll,
  filtered,
  layout,
  idPrefix,
}: FacetPanelProps) {
  const bs = useTranslations("browse");
  const bh = useTranslations("browseHour");
  const canTrack = useCanTrack();
  const following = state.hour === HOUR_NOW;
  const shownHour = resolveHour(state.hour, clockHour);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const hidden = secondaryFilterCount(state, config);
  const [moreOpen, setMoreOpen] = useState(hidden > 0);
  const roomy = layout === "sheet";
  const grid = roomy
    ? "flex flex-col gap-5"
    : "grid grid-cols-1 gap-x-8 gap-y-2.5 xl:grid-cols-[fit-content(58%)_minmax(0,1fr)]";
  const panelFacets = config.facets.filter((facet) => !facet.bar);
  const lead = panelFacets.filter((facet) => config.primary.includes(facet.key));
  const rest = panelFacets.filter((facet) => !config.primary.includes(facet.key));
  const moreId = `${idPrefix}-more`;

  const facetGroup = (facet: BrowseConfig["facets"][number]) => {
    const picked = state.facets[facet.key] ?? [];
    const offered = offeredOptions(facet.options, counts[facet.key], picked);
    if (offered.length === 0) return null;
    const collapsible = offered.length > VISIBLE_OPTIONS + 1;
    const expanded = collapsible && Boolean(open[facet.key]);
    const shown =
      collapsible && !expanded
        ? offered.filter((o, i) => i < VISIBLE_OPTIONS || picked.includes(o.value))
        : offered;
    return (
      <Group
        key={facet.key}
        id={`${idPrefix}-${facet.key}`}
        label={facet.label}
        layout={layout}
        picked={picked.length}
        onClear={() => onClearFacet(facet.key)}
        hiddenCount={offered.length - shown.length}
        expanded={expanded}
        onExpand={() => setOpen((o) => ({ ...o, [facet.key]: !o[facet.key] }))}
      >
        {shown.map((option) => (
          <Chip
            key={option.value}
            pressed={picked.includes(option.value)}
            count={counts[facet.key]?.[option.value] ?? 0}
            roomy={roomy}
            onClick={() => onToggle(facet.key, option.value)}
          >
            <OptionLabel option={option} />
            {option.rarity !== undefined && (
              <span className="sr-only">{`${facet.label} ${option.label}`}</span>
            )}
          </Chip>
        ))}
      </Group>
    );
  };

  const foundGroup = (canTrack || state.found !== "all") && !UNFOUND_SEGMENTS.includes(config.segment) && (
    <Group
      id={`${idPrefix}-found`}
      label={bs("labels.found")}
      layout={layout}
      picked={state.found === "all" ? 0 : 1}
      onClear={() => state.found !== "all" && onFound(state.found)}
      hiddenCount={0}
      expanded={false}
      onExpand={() => {}}
    >
      {offeredFoundChoices(config.segment === "gallery", state.found).map((value) => (
        <Chip
          key={value}
          pressed={state.found === value}
          count={counts.found?.[value]}
          roomy={roomy}
          onClick={() => onFound(value)}
        >
          {bs(FOUND_LABEL[value])}
        </Chip>
      ))}
    </Group>
  );

  const hourGroup = config.hourFilter && (
    <Group
      id={`${idPrefix}-hour`}
      label={bh("label")}
      layout={layout}
      picked={state.hour === null ? 0 : 1}
      onClear={() => onHour(null)}
      hiddenCount={0}
      expanded={false}
      onExpand={() => {}}
    >
      <Chip
        pressed={following}
        count={undefined}
        roomy={roomy}
        onClick={() => onHour(following ? null : HOUR_NOW)}
      >
        {bh("now")}
      </Chip>
      <Select
        aria-label={bh("pick")}
        value={shownHour === null ? "" : String(shownHour)}
        onChange={(event) => onHour(event.target.value === "" ? null : Number(event.target.value))}
      >
        <option value="">{bh("any")}</option>
        {DAY_HOURS.map((hour) => (
          <option key={hour} value={hour}>
            {hourLabel(hour)}
          </option>
        ))}
      </Select>
      <ServerTime />
    </Group>
  );

  const restGroups = rest.map(facetGroup);
  const hasMore = Boolean(config.hourFilter) || restGroups.some(Boolean);
  const clear = !roomy && filtered;

  return (
    <div className={roomy ? "flex flex-col gap-5" : "flex flex-col gap-2.5"}>
      <div className={roomy ? grid : "flex flex-wrap gap-x-10 gap-y-2.5"}>
        {lead.map(facetGroup)}
        {foundGroup}
      </div>
      {hasMore && (
        <div
          id={moreId}
          hidden={!moreOpen}
          className={cn(
            grid,
            "border-t border-line",
            roomy ? "pt-5" : "pt-3",
            !moreOpen && "hidden",
          )}
        >
          {restGroups}
          {hourGroup}
        </div>
      )}
      {(hasMore || clear) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {hasMore ? (
            <button
              type="button"
              aria-expanded={moreOpen}
              aria-controls={moreId}
              onClick={() => setMoreOpen((value) => !value)}
              className={cn(
                "-ml-2.5 inline-flex cursor-pointer items-center gap-1.5 rounded-ctl px-2.5 font-display font-extrabold text-ink hover:bg-panel-edge",
                roomy ? "min-h-11 text-base" : "min-h-9 text-small",
              )}
            >
              {moreOpen ? bs("fewerFilters") : bs("moreFilters")}
              {!moreOpen && hidden > 0 && (
                <span className="inline-flex min-w-5 justify-center rounded-ctl bg-action px-1.5 text-fine leading-5 font-extrabold text-action-ink tabular-nums">
                  {hidden}
                </span>
              )}
              <ChevronIcon width="12" height="12" className={moreOpen ? "rotate-180" : undefined} />
            </button>
          ) : (
            <span />
          )}
          {clear && (
            <Button variant="quiet" size="sm" onClick={onClearAll}>
              <CloseIcon width="12" height="12" />
              {bs("clearAll")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
