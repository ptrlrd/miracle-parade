"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Flag } from "lucide-react";
import { useTranslations } from "next-intl";
import { LeafHeading, Segmented, Tag } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { cn } from "@/lib/cn";
import {
  matchesFilter,
  previewLevels,
  remainingTotals,
  type ArborFilter,
  type ArborItem,
  type ArborViewLevel,
} from "@/lib/luca-arbor-view";

export interface ListSelection {
  level: number;
  from: "tree" | "list";
  n: number;
}

function Items({ list, free }: { list: ArborItem[]; free: string }) {
  const format = useSiteFormatter();
  if (list.length === 0) return null;
  return (
    <ul className="inline-flex flex-wrap items-center gap-x-3 gap-y-1 align-top">
      {list.map((item, at) => (
        <li key={at} className="flex items-center gap-1.5">
          {item.icon && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={item.icon}
              alt=""
              width={24}
              height={24}
              loading="lazy"
              decoding="async"
              className="size-6 flex-none object-contain"
            />
          )}
          {item.href ? (
            <Link href={item.href} className="link tap">
              {item.name}
            </Link>
          ) : (
            <span>{item.name}</span>
          )}
          {item.qty === 0 ? (
            <span className="font-bold">{free}</span>
          ) : (
            item.qty !== undefined &&
            item.qty !== 1 && <span className="text-muted tabular-nums">×{format.number(item.qty)}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

export function LucaArborList({
  headingId,
  levels,
  reached,
  goal,
  runningAt,
  selection,
  costLabel,
  rewardLabel,
  onSelect,
  onToggle,
}: {
  headingId: string;
  levels: ArborViewLevel[];
  reached: number;
  goal: number | null;
  runningAt: Map<number, number>;
  selection: ListSelection | null;
  costLabel: string;
  rewardLabel: string;
  onSelect: (level: number, from: "list") => void;
  onToggle: (level: number) => void;
}) {
  const t = useTranslations("lucaArbor");
  const format = useSiteFormatter();
  const [filter, setFilter] = useState<ArborFilter>("all");
  const [all, setAll] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);

  const numbers = levels.map((each) => each.level);
  const preview = previewLevels(numbers, reached, filter, all);
  const forced = selection?.from === "tree" ? selection.level : null;
  const totals = remainingTotals(levels, reached);
  const shownCount = levels.filter((each) => matchesFilter(each.level, reached, filter)).length;
  const hiddenCount = shownCount - [...preview].length;

  useEffect(() => {
    if (!selection || selection.from !== "tree") return;
    scroller.current
      ?.querySelector<HTMLElement>(`[data-row="${selection.level}"]`)
      ?.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [selection]);

  return (
    <section
      aria-labelledby={headingId}
      id="luca-arbor-nodes" className="scroll-mt-24 flex min-w-0 flex-col gap-2 lg:sticky lg:top-[calc(var(--spacing-header)+1rem)] lg:max-h-[calc(100dvh-var(--spacing-header)-2rem)]"
    >
      <LeafHeading id={headingId} title={t("nodesTitle")} count={levels.length} className="mb-0" />
      <Segmented
        className="shrink-0"
        legend={t("filterLegend")}
        value={filter}
        onChange={(value) => {
          setFilter(value);
          setAll(false);
        }}
        options={[
          { value: "all", label: t("filterAll") },
          { value: "remaining", label: t("filterRemaining") },
          { value: "done", label: t("filterDone") },
        ]}
      />
      <p aria-live="polite" className="shrink-0 text-small font-bold">
        {totals.length === 0 || totals.every((each) => each.qty === 0)
          ? t("remainingNone")
          : t("remainingCost", {
              amounts: format.list(
                totals.map((each) => t("amount", { amount: format.number(each.qty), currency: each.name })),
                { type: "conjunction" },
              ),
            })}
      </p>
      <div
        ref={scroller}
        className="min-h-0 overflow-y-auto rounded-ctl border border-line-strong bg-paper lg:flex-1 [scrollbar-width:thin] [scrollbar-color:var(--line-strong)_transparent]"
      >
        <ol className="flex flex-col divide-y divide-line">
          {levels.map((level) => {
            const checked = level.level <= reached;
            const running = runningAt.get(level.level);
            const filtered = matchesFilter(level.level, reached, filter);
            const previewed = preview.has(level.level) || forced === level.level;
            const isSelected = selection?.level === level.level;
            const cost = level.options.flatMap((option) => option.cost);
            const costList = cost.filter(
              (item, at) => cost.findIndex((other) => other.name === item.name && other.qty === item.qty) === at,
            );
            const unlock = [...new Set(level.options.flatMap((option) => (option.milestone ? [option.milestone] : [])))];
            const names = level.options.map((option, at) => (
              <span key={at}>
                {at > 0 && t("either")}
                {option.href ? (
                  <Link href={option.href} className="link tap">
                    {option.name}
                  </Link>
                ) : (
                  option.name
                )}
              </span>
            ));
            return (
              <li
                key={level.level}
                data-row={level.level}
                data-selected={isSelected ? "" : undefined}
                className={cn(
                  "flex items-start gap-1 border-l-4 px-1 py-1.5",
                  !filtered && "hidden",
                  filtered && !previewed && "max-lg:hidden",
                  isSelected ? "border-pick bg-panel" : "border-transparent",
                  !isSelected && !checked && running !== undefined && "bg-note",
                )}
              >
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  aria-label={t("levelNamed", {
                    level: level.level,
                    name: level.options.map((option) => option.name).join(t("either")),
                  })}
                  onFocus={() => onSelect(level.level, "list")}
                  onClick={() => onToggle(level.level)}
                  className="flex size-11 flex-none cursor-pointer items-center justify-center rounded-ctl focus-visible:outline-[3px] focus-visible:outline-offset-[-3px] focus-visible:outline-focus"
                >
                  <span
                    className={cn(
                      "flex size-7 items-center justify-center rounded-ctl border-2",
                      checked ? "border-pick bg-pick text-pick-ink" : "border-line-strong bg-paper",
                    )}
                  >
                    {checked && <Check className="size-4" strokeWidth={3.2} aria-hidden />}
                  </span>
                </button>
                <div
                  className="min-w-0 flex-1 py-1 pr-2"
                  onClick={(event) => {
                    if (!(event.target instanceof Element && event.target.closest("a"))) onSelect(level.level, "list");
                  }}
                >
                  <p className="flex flex-wrap items-center gap-x-2 text-fine font-extrabold text-muted">
                    {t("level", { level: level.level })}
                    {goal === level.level && (
                      <Tag className="bg-tag-positive text-tag-positive-ink">
                        <Flag aria-hidden className="size-3" strokeWidth={3} />
                        {t("goalTag")}
                      </Tag>
                    )}
                    {running !== undefined && (
                      <span className="font-bold tabular-nums">{t("running", { amount: format.number(running) })}</span>
                    )}
                  </p>
                  <p className="leading-tight font-bold">{names}</p>
                  {unlock.length > 0 && <p className="text-fine text-muted">{unlock.join(t("either"))}</p>}
                  {running !== undefined && level.options.length > 1 && (
                    <p className="text-fine text-muted">{t("galaxyNote")}</p>
                  )}
                  <dl className="mt-1 grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1 text-small">
                    {costList.length > 0 && (
                      <>
                        <dt className="text-fine text-muted">{costLabel}</dt>
                        <dd>
                          <Items list={costList} free={t("free")} />
                        </dd>
                      </>
                    )}
                    {level.reward.length > 0 && (
                      <>
                        <dt className="text-fine text-muted">{rewardLabel}</dt>
                        <dd>
                          <Items list={level.reward} free={t("free")} />
                        </dd>
                      </>
                    )}
                  </dl>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
      {(hiddenCount > 0 || all) && (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll((was) => !was)}
          className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-ctl bg-raise px-4 text-small font-extrabold hover:bg-peach lg:hidden"
        >
          {all ? t("showLess") : t("showAll", { count: shownCount })}
        </button>
      )}
    </section>
  );
}
