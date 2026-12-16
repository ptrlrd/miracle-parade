import { useSyncExternalStore, type KeyboardEvent } from "react";
import { cn } from "@/lib/cn";

export function stageButton(active = false, extra?: string): string {
  return cn(
    "relative inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-full border-2 transition-[background-color,border-color,transform] duration-150 active:scale-95 disabled:cursor-not-allowed disabled:opacity-45 disabled:active:scale-100",
    active
      ? "border-action-press bg-action text-action-ink"
      : "border-line bg-chip text-ink hover:border-line-strong",
    extra,
  );
}

export function cardButton(active: boolean): string {
  return cn(
    "group relative flex h-full w-full min-w-0 cursor-pointer flex-col items-stretch rounded-tile border-[3px] bg-panel p-1.5 pb-2 text-left text-ink transition-[border-color,background-color,transform] duration-150 active:translate-y-px",
    active
      ? "border-action bg-paper"
      : "border-transparent border-b-panel-edge hover:border-line-strong",
  );
}

const NARROW = "(width < 48rem)";

function subscribeNarrow(change: () => void): () => void {
  const query = window.matchMedia(NARROW);
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
}

export function useNarrow(): boolean {
  return useSyncExternalStore(
    subscribeNarrow,
    () => window.matchMedia(NARROW).matches,
    () => false,
  );
}

const ROW_STEP: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };

export function moveAlongRow(event: KeyboardEvent<HTMLElement>): void {
  const item = (event.target as HTMLElement).closest("li");
  if (!item || item.parentElement !== event.currentTarget) return;
  const items = [...event.currentTarget.children];
  const at = items.indexOf(item);
  let next = at;
  if (event.key in ROW_STEP) {
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
    next = at + ROW_STEP[event.key] * (rtl ? -1 : 1);
  } else if (event.key === "Home") next = 0;
  else if (event.key === "End") next = items.length - 1;
  else return;
  const target = items[Math.max(0, Math.min(items.length - 1, next))]?.querySelector<HTMLElement>("button, a");
  if (!target) return;
  event.preventDefault();
  target.focus({ preventScroll: true });
  target.closest("li")?.scrollIntoView({ block: "nearest", inline: "nearest" });
}

export const SHARE_EVENT = "mp-studio-share";
export const ICON = "size-5";
export const ICON_STROKE = 2.25;
