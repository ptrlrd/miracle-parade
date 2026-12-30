export function hashOf(raw: string): string {
  try {
    return decodeURIComponent(raw.replace(/^#/, ""));
  } catch {
    return "";
  }
}

export function shownElementById(id: string): HTMLElement | null {
  const first = document.getElementById(id);
  if (!first || first.getClientRects().length > 0) return first;
  const same = [...document.querySelectorAll<HTMLElement>(`[id="${CSS.escape(id)}"]`)];
  return same.find((element) => element.getClientRects().length > 0) ?? first;
}
