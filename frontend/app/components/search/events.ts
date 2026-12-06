export const OPEN_SEARCH_EVENT = "open-global-search";

export function openSearch(): void {
  window.dispatchEvent(new CustomEvent(OPEN_SEARCH_EVENT));
}
