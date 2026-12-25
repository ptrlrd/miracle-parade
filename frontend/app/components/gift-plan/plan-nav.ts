import type { MouseEvent } from "react";

let pressed = false;

export function openInPlace(event: MouseEvent<HTMLAnchorElement>): void {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
  event.preventDefault();
  pressed = true;
  window.history.pushState(null, "", event.currentTarget.href);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export function takePress(): boolean {
  const was = pressed;
  pressed = false;
  return was;
}
