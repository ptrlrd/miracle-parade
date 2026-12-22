"use client";

import { useId, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { changeArbor, useArbor } from "@/app/components/tools/luca-arbor-store";
import { LucaArborList, type ListSelection } from "@/app/components/tools/LucaArborList";
import { LucaArborTree, type NodeState } from "@/app/components/tools/LucaArborTree";
import { ScrollFade, Select, TextInput } from "@/app/components/ui";
import { cn } from "@/lib/cn";
import {
  MAX_PER_DAY,
  arborHighlights,
  clampReached,
  daysFor,
  highlightsAhead,
  joinOptionNames,
  planTo,
  resolveGoal,
  type ArborData,
  type ArborLevel,
} from "@/lib/luca-arbor";
import type { ArborViewLevel } from "@/lib/luca-arbor-view";

export function LucaArborPlanner({
  levels,
  currency,
  view,
  costLabel,
  rewardLabel,
}: ArborData & { view: ArborViewLevel[]; costLabel: string; rewardLabel: string }) {
  const t = useTranslations("lucaArbor");
  const format = useSiteFormatter();
  const uid = useId();
  const state = useArbor();
  const [selection, setSelection] = useState<ListSelection | null>(null);

  const highlights = useMemo(() => arborHighlights(levels), [levels]);
  const reached = clampReached(state.reached, levels);
  const goal = resolveGoal(state, levels, highlights);
  const plan = useMemo(() => planTo(levels, reached, goal), [levels, reached, goal]);
  const ahead = useMemo(() => highlightsAhead(highlights, reached), [highlights, reached]);
  const total = useMemo(() => levels.reduce((sum, level) => sum + level.cost, 0), [levels]);
  const spent = useMemo(() => planTo(levels, 0, reached).luca, [levels, reached]);
  const runningAt = useMemo(() => new Map(plan.steps.map((step) => [step.level.level, step.total])), [plan]);

  if (levels.length === 0) {
    return <p className="rounded-ctl bg-note px-3.5 py-2.5 font-bold">{t("unavailable")}</p>;
  }

  const coin = currency ?? t("luca");
  const sum = (amount: number) => t("amount", { amount: format.number(amount), currency: coin });
  const nameOf = (level: ArborLevel) =>
    joinOptionNames(
      level.options.map((option) => option.name),
      t("either"),
    );
  const optionLabel = (level: ArborLevel) => t("levelNamed", { level: level.level, name: nameOf(level) });
  const days = daysFor(plan.luca, state.perDay);
  const done = reached >= levels.length;
  const kindOf = (level: number) => view.find((each) => each.level === level)?.options[0].kind ?? "other";
  const stateOf = (level: number): NodeState =>
    level <= reached ? "done" : runningAt.has(level) ? "planned" : "open";
  const select = (level: number, from: "tree" | "list") =>
    setSelection((was) =>
      was && was.level === level && was.from === from ? was : { level, from, n: (was?.n ?? 0) + 1 },
    );

  return (
    <div className="flex flex-col gap-4">
      <section className="panel flex flex-col gap-3" aria-labelledby={`${uid}-plan`}>
        <h2 id={`${uid}-plan`} className="sr-only">
          {t("plan")}
        </h2>
        <div className="grid grid-cols-1 gap-x-3 gap-y-3 sm:grid-cols-2 lg:grid-cols-4 lg:gap-x-5">
          <label className="flex min-w-0 flex-col gap-1">
            <span className="font-extrabold">{t("reached")}</span>
            <Select value={reached} onChange={(event) => changeArbor({ reached: Number(event.target.value) })}>
              {levels.map((level) => (
                <option key={level.level} value={level.level}>
                  {optionLabel(level)}
                </option>
              ))}
            </Select>
          </label>

          {done || goal === null ? (
            <p className="rounded-ctl bg-tag-positive px-3.5 py-2.5 font-bold text-tag-positive-ink sm:col-span-2 lg:col-span-3">
              {t("complete")}
            </p>
          ) : (
            <>
              <label className="flex min-w-0 flex-col gap-1">
                <span className="font-extrabold">{t("goal")}</span>
                <Select value={goal} onChange={(event) => changeArbor({ goal: Number(event.target.value) })}>
                  {levels
                    .filter((level) => level.level > reached)
                    .map((level) => (
                      <option key={level.level} value={level.level}>
                        {optionLabel(level)}
                      </option>
                    ))}
                </Select>
              </label>

              <div aria-live="polite" className="min-w-0">
                <p className="font-extrabold">{t("needed")}</p>
                <p className="font-display text-title leading-none font-extrabold tabular-nums">
                  {sum(plan.luca)}
                </p>
                <p className="mt-1 text-small text-muted">
                  {t("levelsToGo", { count: plan.steps.length, level: goal })}
                </p>
              </div>

              <label className="flex min-w-0 flex-col gap-1">
                <span className="font-extrabold">{t("perDay", { currency: coin })}</span>
                <TextInput
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="off"
                  enterKeyHint="done"
                  placeholder={t("perDayPlaceholder")}
                  value={state.perDay === null ? "" : String(state.perDay)}
                  onChange={(event) => {
                    const typed = event.target.value.replace(/\D/g, "").slice(0, String(MAX_PER_DAY).length);
                    changeArbor({ perDay: Number(typed) > 0 ? Number(typed) : null });
                  }}
                  className="font-extrabold tabular-nums"
                />
                <span aria-live="polite" className="text-small">
                  {days === null ? (
                    <span className="text-muted">{t("perDayHint")}</span>
                  ) : (
                    <span className="font-bold">{t("days", { count: days })}</span>
                  )}
                </span>
              </label>
            </>
          )}
        </div>
        <p className="border-t border-line pt-2 text-fine text-muted">
          {t("spent")}: <span className="font-bold tabular-nums">{sum(spent)}</span>
          {" · "}
          {t("wholeTree")}: <span className="font-bold tabular-nums">{sum(total)}</span>
          {" · "}
          {t("private")}
        </p>
      </section>

      {ahead.length > 0 && (
        <section className="flex flex-col gap-1" aria-labelledby={`${uid}-ahead`}>
          <h2 id={`${uid}-ahead`} className="text-small font-extrabold">
            {t("highlights")}
          </h2>
          <ScrollFade className="overflow-x-auto [scrollbar-width:thin]">
            <ul className="flex w-max gap-2 pb-1">
              {ahead.map((highlight) => {
                const first = highlight.levels[0];
                const picked = goal === first.level;
                return (
                  <li key={highlight.key}>
                    <button
                      type="button"
                      aria-pressed={picked}
                      onClick={() => changeArbor({ goal: first.level })}
                      className={cn(
                        "flex min-h-11 cursor-pointer items-center gap-3 rounded-ctl border border-line-strong px-3 text-left transition-colors duration-150",
                        picked ? "border-pick bg-pick text-pick-ink" : "bg-paper hover:bg-panel",
                      )}
                    >
                      <span className="flex flex-col leading-tight">
                        <span className="text-small font-bold">{nameOf(first)}</span>
                        <span className={cn("text-fine", picked ? "text-pick-ink" : "text-muted")}>
                          {t("atLevels", {
                            count: highlight.levels.length,
                            levels: format.list(
                              highlight.levels.map((level) => String(level.level)),
                              { type: "conjunction" },
                            ),
                          })}
                        </span>
                      </span>
                      <span className="text-small font-extrabold tabular-nums">
                        {sum(planTo(levels, reached, first.level).luca)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </ScrollFade>
        </section>
      )}

      <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(22rem,30rem)] lg:items-start lg:gap-6">
        <LucaArborTree
          headingId={`${uid}-tree`}
          nodes={levels.map((level) => ({ level: level.level, name: nameOf(level), kind: kindOf(level.level) }))}
          stateOf={stateOf}
          goal={goal}
          nextLevel={Math.min(reached + 1, levels.length)}
          selected={selection?.level ?? null}
          pan={selection?.from === "list" ? { level: selection.level, n: selection.n } : null}
          onSelect={(level) => select(level, "tree")}
          planNote={plan.steps.length > 0}
        />
        <LucaArborList
          headingId={`${uid}-list`}
          levels={view}
          reached={reached}
          goal={goal}
          runningAt={runningAt}
          selection={selection}
          costLabel={costLabel}
          rewardLabel={rewardLabel}
          onSelect={(level, from) => select(level, from)}
          onToggle={(level) => changeArbor({ reached: level === reached ? Math.max(1, reached - 1) : level })}
        />
      </div>
    </div>
  );
}
