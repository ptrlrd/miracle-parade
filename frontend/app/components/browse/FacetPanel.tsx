"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { hourLabel } from "@/app/components/home/today";
import { chipClasses, MarkGlyph, Rarity, Select } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import { UNCOLLECTED_SEGMENTS } from "@/lib/entity-links";
import { CheckIcon, ChevronIcon } from "./icons";
import { HOUR_NOW, resolveHour } from "./state";
import type { BrowseConfig, BrowseOption, BrowseState, FoundFilter, HourFilter } from "./types";

const VISIBLE_OPTIONS = 8;
const DAY_HOURS = Array.from({ length: 24 }, (_, hour) => hour);

export interface FacetPanelProps {
  config: BrowseConfig;
  state: BrowseState;
  counts: Record<string, Record<string, number>>;
  onToggle: (facet: string, value: string) => void;
  onFound: (value: Exclude<FoundFilter, "all">) => void;
  onHour: (hour: HourFilter) => void;
  clockHour: number | null;
  onClearFacet: (facet: string) => void;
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
      onClick={onClick}
      className={cn(chipClasses({ pressed, roomy }), empty && "border-dashed text-muted!")}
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
              "inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 font-extrabold text-ink hover:bg-panel-edge",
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
  layout,
  idPrefix,
}: FacetPanelProps) {
  const bs = useTranslations("browse");
  const bh = useTranslations("browseHour");
  const following = state.hour === HOUR_NOW;
  const shownHour = resolveHour(state.hour, clockHour);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const roomy = layout === "sheet";
  return (
    <div
      className={
        roomy ? "flex flex-col gap-5" : "grid grid-cols-1 gap-x-8 gap-y-2.5 xl:grid-cols-[fit-content(58%)_minmax(0,1fr)]"
      }
    >
      {config.facets.map((facet) => {
        const picked = state.facets[facet.key] ?? [];
        const collapsible = facet.options.length > VISIBLE_OPTIONS + 1;
        const expanded = collapsible && Boolean(open[facet.key]);
        const shown =
          collapsible && !expanded
            ? facet.options.filter((o, i) => i < VISIBLE_OPTIONS || picked.includes(o.value))
            : facet.options;
        return (
          <Group
            key={facet.key}
            id={`${idPrefix}-${facet.key}`}
            label={facet.label}
            layout={layout}
            picked={picked.length}
            onClear={() => onClearFacet(facet.key)}
            hiddenCount={facet.options.length - shown.length}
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
      })}
      {config.hourFilter && (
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
            onChange={(event) =>
              onHour(event.target.value === "" ? null : Number(event.target.value))
            }
          >
            <option value="">{bh("any")}</option>
            {DAY_HOURS.map((hour) => (
              <option key={hour} value={hour}>
                {hourLabel(hour)}
              </option>
            ))}
          </Select>
        </Group>
      )}
      {!UNCOLLECTED_SEGMENTS.includes(config.segment) && (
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
          {(["yes", "no"] as const).map((value) => (
            <Chip
              key={value}
              pressed={state.found === value}
              count={counts.found?.[value]}
              roomy={roomy}
              onClick={() => onFound(value)}
            >
              {bs(value === "yes" ? "foundYes" : "foundNo")}
            </Chip>
          ))}
        </Group>
      )}
    </div>
  );
}
