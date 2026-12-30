export function hashOf(raw: string): string {
  try {
    return decodeURIComponent(raw.replace(/^#/, ""));
  } catch {
    return "";
  }
}

export interface PlainClick {
  defaultPrevented: boolean;
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  preventDefault: () => void;
}

export interface HashWindow {
  location: { hash: string };
  history: { pushState: (data: unknown, unused: string, url: string) => void };
  dispatchEvent: (event: Event) => boolean;
}

export function stepToHash(click: PlainClick, key: string, page: HashWindow): boolean {
  if (click.defaultPrevented || click.button !== 0) return false;
  if (click.metaKey || click.ctrlKey || click.shiftKey || click.altKey) return false;
  click.preventDefault();
  if (hashOf(page.location.hash) === key) return true;
  page.history.pushState(null, "", `#${encodeURIComponent(key)}`);
  page.dispatchEvent(new Event("hashchange"));
  return true;
}
