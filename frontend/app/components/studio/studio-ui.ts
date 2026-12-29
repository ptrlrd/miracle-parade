import { useEffect, useRef, useSyncExternalStore, type FocusEvent, type KeyboardEvent, type RefObject } from "react";
import { cn } from "@/lib/cn";
import { gridStep } from "@/lib/grid-keys";

export function stageButton(active = false, extra?: string): string {
  return cn(
    "relative inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-ctl border-2 transition-[background-color,border-color,transform] duration-150 active:scale-95 disabled:cursor-not-allowed disabled:opacity-45 disabled:active:scale-100",
    active
      ? "border-action-press bg-action text-action-ink"
      : "border-line bg-chip text-ink hover:border-line-strong",
    extra,
  );
}

export function cardButton(active: boolean): string {
  return cn(
    "group relative flex h-full w-full min-w-0 cursor-pointer flex-col items-stretch rounded-tile border-[3px] bg-panel p-1 pb-1.5 text-left text-ink transition-[border-color,background-color,transform] duration-150 active:translate-y-px",
    active
      ? "border-action bg-paper"
      : "border-transparent border-b-panel-edge hover:border-line-strong",
  );
}

export function chipTab(selected: boolean): string {
  return cn(
    "inline-flex min-h-11 flex-none cursor-pointer items-center gap-2 rounded-ctl border-2 px-3.5 text-small font-extrabold whitespace-nowrap transition-colors duration-150 focus-visible:outline-offset-1",
    selected
      ? "border-pick bg-pick text-pick-ink"
      : "border-line bg-chip text-ink hover:border-line-strong",
  );
}

export const CHIP_ROW =
  "studio-bleed flex gap-1.5 overflow-x-auto py-1 lg:flex-wrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden";

function subscribeTo(query: string): (change: () => void) => () => void {
  return (change) => {
    const list = window.matchMedia(query);
    list.addEventListener("change", change);
    return () => list.removeEventListener("change", change);
  };
}

const COMPACT = "(width < 64rem)";
const subscribeCompact = subscribeTo(COMPACT);

export function useCompact(): boolean {
  return useSyncExternalStore(
    subscribeCompact,
    () => window.matchMedia(COMPACT).matches,
    () => false,
  );
}

const REDUCED = "(prefers-reduced-motion: reduce)";
const subscribeReduced = subscribeTo(REDUCED);

export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(REDUCED).matches,
    () => false,
  );
}

function subscribeOnline(change: () => void): () => void {
  window.addEventListener("online", change);
  window.addEventListener("offline", change);
  return () => {
    window.removeEventListener("online", change);
    window.removeEventListener("offline", change);
  };
}

export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

const CARD = "[data-card]";
const CARD_INFO = "[data-card-info]";

function columnsOf(items: readonly HTMLElement[]): number {
  const top = items[0]?.offsetTop;
  return Math.max(1, items.filter((item) => item.offsetTop === top).length);
}

function settleStops(list: HTMLElement | null, focused: number | null): void {
  const items = [...(list?.children ?? [])] as HTMLElement[];
  const cards = items.map((item) => item.querySelector<HTMLElement>(CARD));
  const worn = cards.findIndex((card) => card?.getAttribute("aria-pressed") === "true");
  const stop = focused !== null && focused < items.length ? focused : Math.max(0, worn);
  items.forEach((item, at) => {
    const index = at === stop ? "0" : "-1";
    cards[at]?.setAttribute("tabindex", index);
    item.querySelector(CARD_INFO)?.setAttribute("tabindex", index);
  });
}

export function useGridKeys(list: RefObject<HTMLUListElement | null>): {
  onFocus: (event: FocusEvent<HTMLElement>) => void;
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
} {
  const current = useRef<number | null>(null);

  useEffect(() => settleStops(list.current, current.current));

  const onFocus = (event: FocusEvent<HTMLElement>) => {
    const items = [...event.currentTarget.children];
    const at = items.findIndex((item) => item.contains(event.target));
    if (at < 0 || at === current.current) return;
    current.current = at;
    settleStops(event.currentTarget, at);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const items = [...event.currentTarget.children] as HTMLElement[];
    const at = items.findIndex((item) => item.contains(event.target as Node));
    if (at < 0) return;
    const next = gridStep(event.key, {
      at,
      total: items.length,
      columns: columnsOf(items),
      rtl: getComputedStyle(event.currentTarget).direction === "rtl",
    });
    if (next === null) return;
    event.preventDefault();
    const card = items[next].querySelector<HTMLElement>(CARD);
    card?.focus({ preventScroll: true });
    card?.scrollIntoView({ block: "nearest", behavior: "instant" });
  };

  return { onFocus, onKeyDown };
}

export const ICON = "size-5";
export const ICON_STROKE = 2.25;
