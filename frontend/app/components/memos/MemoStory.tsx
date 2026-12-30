"use client";

import { CheckCheck, ChevronRight, X } from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import Modal from "@/app/components/shell/Modal";
import { IconTile } from "@/app/components/ui/IconTile";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import type { EntityKind } from "@/types/game-data";
import { JumpLink } from "./JumpLink";
import {
  clampMemoNumber,
  fillTemplate,
  gateAhead,
  keysUpTo,
  memoMatches,
} from "./memo-blocks";
import { MEMO_SHOW_ALL_EVENT, jumpAfterPaint, jumpTo } from "./memo-jump";
import {
  readMemoProgress,
  saveMemoProgress,
  useHydrated,
  useMemoProgress,
} from "./memo-progress";

export interface MemoNeighbor {
  id: string;
  kind: EntityKind;
  name: string;
  href: string;
}

export interface MemoStep {
  key: string;
  number: number;
  title: string;
  gate?: string;
  gateNote?: string;
  opens?: string;
  neighbors?: MemoNeighbor[];
}

export interface MemoStoryBlock {
  id: string;
  heading: string;
  from: number;
  to: number;
  steps: MemoStep[];
}

export interface MemoStoryLabels {
  progressTitle: string;
  progressCount: string;
  nextUp: string;
  nextShort: string;
  progressAll: string;
  clear: string;
  markDone: string;
  markedDone: string;
  markDoneFor: string;
  upToHere: string;
  upToHereShort: string;
  nextMeta: string;
  goInvalid: string;
  skipToStory: string;
  jumpFiltered: string;
  neighborOwn: string;
  openNeighbor: string;
  movedBack: string;
  upToHereFor: string;
  upToNumber: string;
  go: string;
  nextTag: string;
  gateBefore: string;
  markedUpTo: string;
  cleared: string;
  undo: string;
  filterLabel: string;
  filterPlaceholder: string;
  filterCount: string;
  filterEmpty: string;
  clearFilter: string;
  jump: string;
  jumpOpen: string;
  jumpTitle: string;
  showMemos: string;
  close: string;
  neighborChip: string;
  featureChip: string;
}

const CHIP =
  "inline-flex min-h-11 items-center rounded-ctl bg-raise px-3.5 py-1 text-fine font-extrabold hover:bg-peach";
const FIELD =
  "h-11 min-w-0 rounded-ctl bg-paper px-4 text-base text-ink border border-line-strong transition-colors duration-150 placeholder:text-muted hover:border-muted sm:text-small";
const SMALL_BUTTON =
  "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-ctl bg-raise px-4 text-small font-extrabold text-ink hover:bg-peach active:bg-peach-deep";

function Tick({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      aria-hidden
      className={cn("size-4 shrink-0", className)}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4.5 10.5l3.8 3.8 7.2-8.3" />
    </svg>
  );
}

function useVisible<T extends Element>(initial: boolean) {
  const ref = useRef<T>(null);
  const [visible, setVisible] = useState(initial);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) =>
      setVisible(entry.isIntersecting),
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [ref, visible] as const;
}

export interface MemoNeighborPage {
  name: string;
  href: string;
}

export function MemoStory({
  blocks,
  labels,
  neighborPages,
  heading,
  features,
  neighbors,
}: {
  blocks: MemoStoryBlock[];
  labels: MemoStoryLabels;
  neighborPages: MemoNeighborPage[];
  heading: ReactNode;
  features: ReactNode;
  neighbors: ReactNode;
}) {
  const done = useMemoProgress();
  const ready = useHydrated();
  const [query, setQuery] = useState("");
  const [sheet, setSheet] = useState(false);
  const [goValue, setGoValue] = useState("");
  const [undo, setUndo] = useState<{
    message: string;
    previous: string[];
  } | null>(null);
  const [cardRef, cardVisible] = useVisible<HTMLElement>(true);
  const [storyRef, storyVisible] = useVisible<HTMLDivElement>(false);
  const needle = query.trim().toLowerCase();
  const steps = blocks.flatMap((block) => block.steps);
  const total = steps.length;
  const doneCount = steps.filter((step) => done.has(step.key)).length;
  const next = steps.find((step) => !done.has(step.key));
  const gate = next ? gateAhead(steps, next.number) : undefined;
  const gateLine = gate
    ? fillTemplate(labels.gateBefore, {
        number: gate.number,
        note: gate.gateNote ?? gate.gate ?? "",
      })
    : undefined;
  const matches = (step: MemoStep) => memoMatches(step, needle);
  const shown = steps.filter(matches).length;
  const nextNeighbor = next?.neighbors?.[0];
  const ownNeighbor =
    needle && shown === 0
      ? neighborPages.find((page) => page.name.toLowerCase().includes(needle))
      : undefined;
  const emptyMessage = (
    <>
      <span>
        {ownNeighbor
          ? fillTemplate(labels.neighborOwn, { name: ownNeighbor.name })
          : labels.filterEmpty}
      </span>
      {ownNeighbor && (
        <Link
          href={ownNeighbor.href}
          className="link inline-flex min-h-11 items-center font-bold"
        >
          {fillTemplate(labels.openNeighbor, { name: ownNeighbor.name })}
        </Link>
      )}
    </>
  );
  const goNumber = clampMemoNumber(goValue, total);
  const countText = fillTemplate(labels.progressCount, {
    done: doneCount,
    total,
  });

  useEffect(() => {
    const showAll = () => setQuery("");
    window.addEventListener(MEMO_SHOW_ALL_EVENT, showAll);
    return () => window.removeEventListener(MEMO_SHOW_ALL_EVENT, showAll);
  }, []);

  useEffect(() => {
    if (!undo) return;
    const timer = window.setTimeout(() => setUndo(null), 10000);
    return () => window.clearTimeout(timer);
  }, [undo]);

  const toggle = (key: string) => {
    const updated = new Set(readMemoProgress());
    if (updated.has(key)) updated.delete(key);
    else updated.add(key);
    saveMemoProgress(updated);
  };

  const markUpTo = (number: number) => {
    const previous = [...readMemoProgress()];
    const keys = keysUpTo(steps, number);
    const kept = new Set(keys);
    const clearedAbove = previous.some((key) => !kept.has(key));
    saveMemoProgress(kept);
    setUndo({
      message: fillTemplate(
        clearedAbove ? labels.movedBack : labels.markedUpTo,
        { number },
      ),
      previous,
    });
  };

  const clearAll = () => {
    const previous = [...readMemoProgress()];
    saveMemoProgress(new Set());
    setUndo({ message: labels.cleared, previous });
  };

  const undoLast = () => {
    if (!undo) return;
    saveMemoProgress(new Set(undo.previous));
    setUndo(null);
  };

  const submitNumber = (event: FormEvent) => {
    event.preventDefault();
    const number = clampMemoNumber(goValue, total);
    if (number === null) return;
    markUpTo(number);
    setGoValue("");
    jumpTo([`memo-${Math.min(number + 1, total)}`]);
  };

  const closeSheet = () => {
    setSheet(false);
    if (needle) jumpAfterPaint(["memo-list"]);
  };

  const closeThenJump = (ids: string[]) => () => {
    setSheet(false);
    jumpAfterPaint(ids);
  };

  const tools = (suffix: string, onJump?: (ids: string[]) => () => void) => (
    <>
      <div role="search" className="flex flex-col gap-1.5">
        <label
          htmlFor={`memo-filter-${suffix}`}
          className="text-small font-bold"
        >
          {labels.filterLabel}
        </label>
        <input
          id={`memo-filter-${suffix}`}
          type="search"
          value={query}
          onChange={(event) => {
            const value = event.target.value;
            const list = document.getElementById("memo-list");
            if (
              !onJump &&
              needle === "" &&
              value.trim() !== "" &&
              list &&
              list.getBoundingClientRect().top < 0
            )
              jumpAfterPaint(["memo-list"], false);
            setQuery(value);
          }}
          placeholder={labels.filterPlaceholder}
          autoComplete="off"
          className={cn(FIELD, "w-full")}
        />
        {needle && (
          <p
            aria-live="polite"
            className="flex flex-wrap items-center gap-x-3 text-small text-muted tabular-nums"
          >
            {shown === 0 ? (
              emptyMessage
            ) : (
              <span>
                {fillTemplate(labels.filterCount, { count: shown, total })}
              </span>
            )}
            <button
              type="button"
              onClick={() => setQuery("")}
              className="link inline-flex min-h-11 cursor-pointer items-center font-bold"
            >
              {labels.clearFilter}
            </button>
          </p>
        )}
      </div>
      <nav aria-label={labels.jump}>
        <ul className="flex flex-wrap gap-1.5">
          {blocks.map((block) => (
            <li
              key={block.id}
              className="flex-none"
              hidden={block.steps.every((step) => !matches(step))}
            >
              <JumpLink
                targets={[block.id]}
                onJump={onJump ? onJump([block.id]) : undefined}
                className={CHIP}
              >
                {block.from}–{block.to}
              </JumpLink>
            </li>
          ))}
          {[
            { label: labels.neighborChip, id: "neighbor-memos" },
            { label: labels.featureChip, id: "feature-unlocks" },
          ].map((chip) => (
            <li key={chip.id} className="flex-none">
              <JumpLink
                targets={[chip.id]}
                onJump={onJump ? onJump([chip.id]) : undefined}
                className={CHIP}
              >
                {chip.label}
              </JumpLink>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );

  return (
    <div
      ref={storyRef}
      className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-x-6 lg:gap-y-8"
    >
      <div className="lg:col-start-2 lg:row-start-1">{heading}</div>

      <aside className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-24 lg:-m-1 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto lg:p-1 lg:col-start-1 lg:row-span-4 lg:row-start-1 lg:self-start">
        <section
          ref={cardRef}
          aria-labelledby="memo-progress-title"
          className="panel flex flex-col gap-2.5"
        >
          <h3 id="memo-progress-title" className="text-subhead max-lg:sr-only">
            {labels.progressTitle}
          </h3>
          <div className="flex flex-wrap items-center justify-between gap-x-2">
            <p className="font-display text-headline font-extrabold tabular-nums lg:text-subhead">
              {countText}
            </p>
            {ready && doneCount > 0 && (
              <button
                type="button"
                onClick={clearAll}
                className="link inline-flex min-h-11 cursor-pointer items-center px-1 text-small whitespace-nowrap"
              >
                {labels.clear}
              </button>
            )}
          </div>
          <div
            role="progressbar"
            aria-labelledby="memo-progress-title"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={doneCount}
            className="h-2.5 overflow-hidden rounded-tag bg-chip"
          >
            <div
              className="h-full bg-action transition-[width] duration-300 motion-reduce:transition-none"
              style={{ width: `${total ? (doneCount / total) * 100 : 0}%` }}
            />
          </div>
          {next ? (
            <JumpLink
              targets={[`memo-${next.number}`]}
              className="flex min-h-11 w-full min-w-0 items-center gap-2 rounded-ctl bg-paper px-3 py-1 border border-line-strong hover:border-muted"
            >
              {nextNeighbor && (
                <IconTile
                  entity={{ id: nextNeighbor.id, kind: nextNeighbor.kind }}
                  size="xs"
                />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-micro text-muted">
                  {fillTemplate(labels.nextMeta, { number: next.number })}
                  {nextNeighbor ? ` · ${nextNeighbor.name}` : ""}
                </span>
                <span className="block truncate font-bold lg:line-clamp-2 lg:whitespace-normal">
                  {next.title}
                </span>
              </span>
              <ChevronRight
                aria-hidden
                className="size-5 shrink-0 text-muted"
              />
            </JumpLink>
          ) : (
            <p className="text-small">{labels.progressAll}</p>
          )}
          {gateLine && (
            <p className="rounded-ctl bg-note px-3 py-2 text-small font-bold">
              {gateLine}
            </p>
          )}
          <form
            onSubmit={submitNumber}
            className="flex items-center gap-1.5 sm:gap-2 lg:flex-wrap"
          >
            <label
              htmlFor="memo-up-to-number"
              className="min-w-0 flex-1 text-fine leading-tight font-bold sm:text-small lg:basis-full"
            >
              {labels.upToNumber}
            </label>
            <input
              id="memo-up-to-number"
              type="number"
              inputMode="numeric"
              min={1}
              max={total}
              value={goValue}
              onChange={(event) => setGoValue(event.target.value)}
              className={cn(FIELD, "w-14 shrink-0 px-1.5 text-center sm:w-16")}
            />
            <button
              type="submit"
              disabled={goNumber === null}
              className={cn(
                SMALL_BUTTON,
                "shrink-0 px-3 disabled:cursor-not-allowed disabled:opacity-55 sm:px-4",
              )}
            >
              {labels.go}
            </button>
          </form>
          {goValue !== "" && goNumber === null && (
            <p role="alert" className="text-fine font-bold text-danger">
              {fillTemplate(labels.goInvalid, { total })}
            </p>
          )}
        </section>

        <div className="flex flex-col gap-4 max-lg:hidden">{tools("rail")}</div>
        <JumpLink
          targets={["memo-list"]}
          className="link sr-only focus:not-sr-only focus:inline-flex focus:min-h-11 focus:items-center"
        >
          {labels.skipToStory}
        </JumpLink>
      </aside>

      <div className="min-w-0 lg:col-start-2 lg:row-start-4">{neighbors}</div>

      <div
        id="memo-list"
        className="flex min-w-0 scroll-mt-40 flex-col gap-6 outline-none lg:col-start-2 lg:row-start-2 lg:scroll-mt-24"
      >
        {needle && (
          <p
            aria-live="polite"
            className="flex min-h-11 flex-wrap items-center gap-x-3 text-small tabular-nums"
          >
            {shown === 0 ? (
              emptyMessage
            ) : (
              <span>
                {fillTemplate(labels.filterCount, { count: shown, total })}
              </span>
            )}
            <button
              type="button"
              onClick={() => setQuery("")}
              className="link inline-flex min-h-11 cursor-pointer items-center font-bold"
            >
              {labels.clearFilter}
            </button>
          </p>
        )}
        {blocks.map((block) => {
          const visible = block.steps.filter(matches).length;
          return (
            <section
              key={block.id}
              id={block.id}
              aria-labelledby={`${block.id}-title`}
              hidden={visible === 0}
              className="scroll-mt-24"
            >
              <div className="mb-1 flex items-end justify-between gap-2">
                <h3 id={`${block.id}-title`} className="text-subhead">
                  {block.heading}
                </h3>
                <div aria-hidden className="flex gap-1 sm:hidden">
                  <span className="w-11 text-center text-micro leading-tight font-bold text-muted">
                    {labels.upToHereShort}
                  </span>
                  <span className="w-11 text-center text-micro leading-tight font-bold text-muted">
                    {labels.markedDone}
                  </span>
                </div>
              </div>
              <ol>
                {block.steps.map((step) => {
                  const isDone = done.has(step.key);
                  const isNext = next?.key === step.key;
                  return (
                    <li
                      key={step.key}
                      id={`memo-${step.number}`}
                      hidden={!matches(step)}
                      className="grid scroll-mt-24 grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-x-2 border-t border-line py-3 first:border-t-0 sm:gap-x-3"
                    >
                      {step.gate && (
                        <p className="col-span-3 mb-2 rounded-ctl bg-note px-3 py-1.5 text-small">
                          {fillTemplate(labels.gateBefore, {
                            number: step.number,
                            note: step.gateNote ?? step.gate,
                          })}
                        </p>
                      )}
                      <span
                        aria-hidden
                        className={cn(
                          "flex size-9 items-center justify-center rounded-ctl font-display text-small font-extrabold",
                          isDone ? "bg-pick text-pick-ink" : "bg-chip",
                        )}
                      >
                        {step.number}
                      </span>
                      <div className="flex min-w-0 flex-col items-start gap-1">
                        <p className="font-bold">
                          {step.title}
                          {isNext && (
                            <span className="ms-2 rounded-tag bg-tag-notice px-1.5 py-0.5 text-micro font-bold text-tag-notice-ink">
                              {labels.nextTag}
                            </span>
                          )}
                        </p>
                        {step.opens && (
                          <p className="rounded-tag bg-tile-plum px-1.5 py-0.5 text-micro font-bold">
                            {step.opens}
                          </p>
                        )}
                        {step.neighbors && step.neighbors.length > 0 && (
                          <p className="flex flex-wrap gap-x-4">
                            {step.neighbors.map((neighbor) => (
                              <Link
                                key={neighbor.id}
                                href={neighbor.href}
                                className="link inline-flex min-h-11 items-center gap-2 font-bold"
                              >
                                <IconTile
                                  entity={{
                                    id: neighbor.id,
                                    kind: neighbor.kind,
                                  }}
                                  size="xs"
                                />
                                <span>{neighbor.name}</span>
                              </Link>
                            ))}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 sm:gap-2">
                        <button
                          type="button"
                          aria-label={fillTemplate(labels.upToHereFor, {
                            title: step.title,
                          })}
                          title={labels.upToHere}
                          onClick={() => markUpTo(step.number)}
                          className="inline-flex size-11 cursor-pointer items-center justify-center gap-1.5 rounded-ctl bg-raise text-small font-extrabold text-ink hover:bg-peach active:bg-peach-deep sm:w-auto sm:px-3.5"
                        >
                          <CheckCheck aria-hidden className="size-5" />
                          <span className="max-sm:hidden">
                            {labels.upToHere}
                          </span>
                        </button>
                        <button
                          type="button"
                          aria-pressed={isDone}
                          aria-label={fillTemplate(labels.markDoneFor, {
                            title: step.title,
                          })}
                          title={labels.markDone}
                          onClick={() => toggle(step.key)}
                          className={cn(
                            "inline-flex size-11 cursor-pointer items-center justify-center gap-1.5 rounded-ctl text-small font-extrabold sm:w-auto sm:min-w-[7.75rem] sm:px-3.5",
                            isDone
                              ? "bg-pick text-pick-ink"
                              : "bg-chip text-ink border border-line-strong hover:bg-peach",
                          )}
                        >
                          <Tick
                            className={cn(
                              "size-5 sm:size-4",
                              !isDone && "max-sm:text-muted",
                            )}
                          />
                          <span className="max-sm:hidden">
                            {isDone ? labels.markedDone : labels.markDone}
                          </span>
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          );
        })}
      </div>

      <div className="min-w-0 lg:col-start-2 lg:row-start-3">{features}</div>

      {ready && !cardVisible && storyVisible && (
        <div className="fixed inset-x-0 top-header z-bar border-b border-line bg-ground lg:hidden">
          <div className="mx-auto flex max-w-2xl items-center gap-2 px-3">
            {next ? (
              <JumpLink
                targets={[`memo-${next.number}`]}
                className="flex min-h-11 min-w-0 flex-1 items-center gap-2"
              >
                {nextNeighbor && (
                  <IconTile
                    entity={{ id: nextNeighbor.id, kind: nextNeighbor.kind }}
                    size="xs"
                  />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block text-small font-extrabold tabular-nums">
                    {countText}
                  </span>
                  <span className="block truncate text-fine text-muted">
                    {fillTemplate(labels.nextShort, {
                      number: next.number,
                      title: next.title,
                    })}
                    {nextNeighbor ? ` · ${nextNeighbor.name}` : ""}
                  </span>
                </span>
              </JumpLink>
            ) : (
              <p className="min-w-0 flex-1 text-small font-extrabold">
                {labels.progressAll}
              </p>
            )}
            <button
              type="button"
              onClick={() => setSheet(true)}
              aria-haspopup="dialog"
              className={cn(
                SMALL_BUTTON,
                needle && "bg-tag-notice text-tag-notice-ink",
              )}
            >
              {needle ? labels.jumpFiltered : labels.jumpOpen}
            </button>
          </div>
          {gateLine && (
            <p className="mx-auto max-w-2xl truncate px-3 pb-1.5 text-fine font-bold">
              {gateLine}
            </p>
          )}
        </div>
      )}

      {sheet && (
        <Modal
          onClose={closeSheet}
          label={labels.jumpTitle}
          className="items-end justify-center p-2 lg:hidden"
        >
          <div className="flex max-h-[88dvh] w-full max-w-lg flex-col gap-4 overflow-y-auto rounded-panel border border-line bg-sheet p-4 text-ink shadow-pop">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-subhead">{labels.jumpTitle}</h2>
              <button
                type="button"
                onClick={closeSheet}
                aria-label={labels.close}
                className="inline-flex size-11 cursor-pointer items-center justify-center rounded-ctl bg-raise"
              >
                <X aria-hidden className="size-5" />
              </button>
            </div>
            {tools("sheet", closeThenJump)}
            <button
              type="button"
              onClick={closeSheet}
              className={cn(SMALL_BUTTON, "w-full")}
            >
              {fillTemplate(labels.showMemos, { count: shown })}
            </button>
          </div>
        </Modal>
      )}

      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-[5.25rem] z-notice flex justify-center px-3 lg:bottom-3"
      >
        {undo && (
          <div className="pointer-events-auto flex items-center gap-1 rounded-ctl border border-line bg-sheet py-1 pr-1 pl-4 shadow-pop">
            <span className="text-small font-bold">{undo.message}</span>
            <button
              type="button"
              onClick={undoLast}
              className="link inline-flex min-h-11 cursor-pointer items-center px-3"
            >
              {labels.undo}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
