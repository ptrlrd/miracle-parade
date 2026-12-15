"use client";

import { useId, useMemo } from "react";
import { useTranslations } from "next-intl";
import { useSiteFormatter } from "@/i18n/use-site-formatter";
import { Check, Flag } from "lucide-react";
import { changeArbor, useArbor } from "@/app/components/tools/luca-arbor-store";
import { RuledList, RuledRow, Select, Tag, TextInput } from "@/app/components/ui";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import {
  ARBOR_GUIDE,
  ARBOR_TABLE,
  MAX_PER_DAY,
  arborHighlights,
  clampReached,
  daysFor,
  highlightsAhead,
  planTo,
  resolveGoal,
  type ArborData,
  type ArborLevel,
} from "@/lib/luca-arbor";

const ROW =
  "flex min-h-14 w-full cursor-pointer items-center gap-3 rounded-ctl border-2 px-3 py-2 text-left transition-colors duration-150";
const ROW_OFF = "border-line bg-paper hover:border-line-strong";
const ROW_ON = "border-action-press bg-action/25";

export function LucaArborPlanner({ levels, currency }: ArborData) {
  const t = useTranslations("lucaArbor");
  const format = useSiteFormatter();
  const uid = useId();
  const state = useArbor();

  const highlights = useMemo(() => arborHighlights(levels), [levels]);
  const reached = clampReached(state.reached, levels);
  const goal = resolveGoal(state, levels, highlights);
  const plan = useMemo(() => planTo(levels, reached, goal), [levels, reached, goal]);
  const ahead = useMemo(() => highlightsAhead(highlights, reached), [highlights, reached]);
  const total = useMemo(() => levels.reduce((sum, level) => sum + level.cost, 0), [levels]);
  const spent = useMemo(() => planTo(levels, 0, reached).luca, [levels, reached]);

  if (levels.length === 0) {
    return <p className="rounded-ctl bg-note px-3.5 py-2.5 font-bold">{t("unavailable")}</p>;
  }

  const coin = currency ?? t("luca");
  const sum = (amount: number) => t("amount", { amount: format.number(amount), currency: coin });
  const luca = (amount: number) => (amount === 0 ? t("free") : sum(amount));
  const nameOf = (level: ArborLevel) =>
    level.options.map((option) => option.name).join(t("either"));
  const unlockOf = (level: ArborLevel) =>
    [...new Set(level.options.flatMap((option) => (option.milestone ? [option.milestone] : [])))].join(
      t("either"),
    );
  const optionLabel = (level: ArborLevel) => t("levelNamed", { level: level.level, name: nameOf(level) });
  const days = daysFor(plan.luca, state.perDay);
  const done = reached >= levels.length;

  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:items-start lg:gap-6">
      <div className="flex min-w-0 flex-col gap-4">
        <section className="panel flex flex-col gap-3" aria-labelledby={`${uid}-plan`}>
          <h2 id={`${uid}-plan`} className="font-display text-lead font-extrabold">
            {t("plan")}
          </h2>
          <label className="flex flex-col gap-1">
            <span className="font-extrabold">{t("reached")}</span>
            <Select
              value={reached}
              onChange={(event) => changeArbor({ reached: Number(event.target.value) })}
            >
              {levels.map((level) => (
                <option key={level.level} value={level.level}>
                  {optionLabel(level)}
                </option>
              ))}
            </Select>
            <span className="text-fine text-muted">{t("private")}</span>
          </label>

          {done || goal === null ? (
            <p className="rounded-ctl bg-tag-positive px-3.5 py-2.5 font-bold text-tag-positive-ink">
              {t("complete")}
            </p>
          ) : (
            <>
              <label className="flex flex-col gap-1">
                <span className="font-extrabold">{t("goal")}</span>
                <Select
                  value={goal}
                  onChange={(event) => changeArbor({ goal: Number(event.target.value) })}
                >
                  {levels
                    .filter((level) => level.level > reached)
                    .map((level) => (
                      <option key={level.level} value={level.level}>
                        {optionLabel(level)}
                      </option>
                    ))}
                </Select>
              </label>

              <div aria-live="polite" className="border-t-2 border-dashed border-line pt-3">
                <p className="font-extrabold">{t("needed")}</p>
                <p className="font-display text-title leading-none font-extrabold tabular-nums">
                  {sum(plan.luca)}
                </p>
                <p className="mt-1 text-small text-muted">
                  {t("levelsToGo", { count: plan.steps.length, level: goal })}
                </p>
              </div>

              <label className="flex flex-col gap-1 border-t-2 border-dashed border-line pt-3">
                <span className="font-extrabold">{t("perDay", { currency: coin })}</span>
                <TextInput
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="off"
                  enterKeyHint="done"
                  placeholder={t("perDayPlaceholder")}
                  value={state.perDay === null ? "" : String(state.perDay)}
                  onChange={(event) => {
                    const typed = event.target.value
                      .replace(/\D/g, "")
                      .slice(0, String(MAX_PER_DAY).length);
                    changeArbor({ perDay: Number(typed) > 0 ? Number(typed) : null });
                  }}
                  className="max-w-44 font-extrabold tabular-nums"
                />
                <span aria-live="polite" className="text-small">
                  {days === null ? (
                    <span className="text-muted">{t("perDayHint")}</span>
                  ) : (
                    <span className="font-bold">{t("days", { count: days })}</span>
                  )}
                </span>
                <span className="text-fine text-muted">{t("daysNote")}</span>
              </label>
            </>
          )}

          <RuledList>
            <RuledRow label={t("spent")}>{sum(spent)}</RuledRow>
            <RuledRow label={t("wholeTree")}>{sum(total)}</RuledRow>
          </RuledList>
        </section>

        {ahead.length > 0 && (
          <section className="flex flex-col gap-2" aria-labelledby={`${uid}-ahead`}>
            <div>
              <h2 id={`${uid}-ahead`} className="font-display text-lead font-extrabold">
                {t("highlights")}
              </h2>
              <p className="text-small text-muted">{t("highlightsNote")}</p>
            </div>
            <ul className="flex flex-col gap-1.5">
              {ahead.map((highlight) => {
                const first = highlight.levels[0];
                const picked = goal === first.level;
                return (
                  <li key={highlight.key}>
                    <button
                      type="button"
                      aria-pressed={picked}
                      onClick={() => changeArbor({ goal: first.level })}
                      className={cn(ROW, picked ? ROW_ON : ROW_OFF)}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block leading-tight font-bold">{nameOf(first)}</span>
                        <span className="block text-fine text-muted">
                          {t("atLevels", {
                            count: highlight.levels.length,
                            levels: format.list(
                              highlight.levels.map((level) => String(level.level)),
                              { type: "conjunction" },
                            ),
                          })}
                        </span>
                      </span>
                      <span className="flex-none text-right text-small font-extrabold tabular-nums">
                        {sum(planTo(levels, reached, first.level).luca)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {plan.steps.length > 0 && (
          <section className="flex flex-col gap-2" aria-labelledby={`${uid}-steps`}>
            <h2 id={`${uid}-steps`} className="font-display text-lead font-extrabold">
              {t("steps", { level: goal ?? levels.length })}
            </h2>
            <ol className="flex flex-col gap-1.5">
              {plan.steps.map(({ level, total: running }) => (
                <li
                  key={level.level}
                  className="flex min-h-14 items-center gap-3 rounded-ctl border-2 border-line bg-paper px-3 py-2"
                >
                  <span className="flex size-9 flex-none items-center justify-center rounded-full bg-panel-edge font-display font-extrabold tabular-nums">
                    <span className="sr-only">{t("level", { level: level.level })}</span>
                    <span aria-hidden>{level.level}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block leading-tight font-bold">{nameOf(level)}</span>
                    {unlockOf(level) && (
                      <span className="block text-fine text-muted">{unlockOf(level)}</span>
                    )}
                    {level.options.length > 1 && (
                      <span className="block text-fine text-muted">{t("galaxyNote")}</span>
                    )}
                  </span>
                  <span className="flex-none text-right tabular-nums">
                    <span className="block text-small font-extrabold">{luca(level.cost)}</span>
                    <span className="block text-fine text-muted">
                      {t("running", { amount: format.number(running) })}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>

      <section className="flex min-w-0 flex-col gap-2" aria-labelledby={`${uid}-tree`}>
        <div>
          <h2 id={`${uid}-tree`} className="font-display text-lead font-extrabold">
            {t("tree")}
          </h2>
          <p className="text-small text-muted">{t("treeNote")}</p>
        </div>
        <ol className="flex flex-col gap-1.5">
          {levels.map((level) => {
            const checked = level.level <= reached;
            return (
              <li key={level.level}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={checked}
                  onClick={() =>
                    changeArbor({
                      reached: level.level === reached ? Math.max(1, reached - 1) : level.level,
                    })
                  }
                  className={cn(ROW, checked ? ROW_ON : ROW_OFF)}
                >
                  <span
                    className={cn(
                      "flex size-7 flex-none items-center justify-center rounded-full border-2",
                      checked
                        ? "border-action-press bg-action text-action-ink"
                        : "border-line-strong bg-paper",
                    )}
                  >
                    {checked && <Check className="size-4" strokeWidth={3.2} aria-hidden />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-fine font-extrabold text-muted">
                      {t("level", { level: level.level })}
                    </span>
                    <span className="block leading-tight font-bold">{nameOf(level)}</span>
                    {unlockOf(level) && (
                      <span className="block text-fine text-muted">{unlockOf(level)}</span>
                    )}
                  </span>
                  <span className="flex flex-none flex-col items-end gap-1 text-right text-small font-extrabold tabular-nums">
                    {luca(level.cost)}
                    {goal === level.level && (
                      <Tag className="bg-tag-positive text-tag-positive-ink">
                        <Flag aria-hidden className="size-3" strokeWidth={3} />
                        {t("goalTag")}
                      </Tag>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        <p className="text-fine text-muted">
          {t("levelsNote")}{" "}
          <Link href={ARBOR_GUIDE} className="link">
            {t("guideLink")}
          </Link>
          {" · "}
          <Link href={`/data/${ARBOR_TABLE}`} className="link">
            {t("tableLink")}
          </Link>
        </p>
      </section>
    </div>
  );
}
