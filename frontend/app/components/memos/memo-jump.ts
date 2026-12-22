export const MEMO_SHOW_ALL_EVENT = "mp-memo-show-all";

const FAR_SCREENS = 3;

function visibleTarget(ids: readonly string[]): HTMLElement | null {
  for (const id of ids) {
    const element = document.getElementById(id);
    if (element && element.getClientRects().length > 0) return element;
  }
  return null;
}

function scrollToTarget(element: HTMLElement, focus: boolean): void {
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const far =
    Math.abs(element.getBoundingClientRect().top) >
    window.innerHeight * FAR_SCREENS;
  element.scrollIntoView({
    behavior: reduced || far ? "instant" : "smooth",
    block: "start",
  });
  if (!focus) return;
  if (!element.hasAttribute("tabindex")) element.setAttribute("tabindex", "-1");
  element.focus({ preventScroll: true });
}

export function jumpTo(ids: readonly string[], focus = true): void {
  const target = visibleTarget(ids);
  if (target) {
    scrollToTarget(target, focus);
    return;
  }
  if (!ids.some((id) => document.getElementById(id))) return;
  window.dispatchEvent(new Event(MEMO_SHOW_ALL_EVENT));
  window.requestAnimationFrame(() =>
    window.requestAnimationFrame(() => {
      const shown = visibleTarget(ids);
      if (shown) scrollToTarget(shown, focus);
    }),
  );
}

export function jumpAfterPaint(ids: readonly string[], focus = true): void {
  window.requestAnimationFrame(() =>
    window.requestAnimationFrame(() => jumpTo(ids, focus)),
  );
}
