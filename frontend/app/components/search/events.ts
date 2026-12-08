export const OPEN_SEARCH_EVENT = "open-global-search";

export interface SearchAnchor {
  top: number;
  left: number;
  width: number;
}

export interface SearchRequest {
  anchor?: SearchAnchor;
  seed?: string;
}

export function openSearch(request: SearchRequest = {}): void {
  window.dispatchEvent(new CustomEvent<SearchRequest>(OPEN_SEARCH_EVENT, { detail: request }));
}

export function openSearchAt(element: HTMLElement, seed?: string): void {
  const { top, left, width } = element.getBoundingClientRect();
  openSearch({ anchor: { top, left, width }, seed });
}
