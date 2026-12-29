export const STUDIO_HINT_KEY = "mp-studio-hint";

type HintStorage = Pick<Storage, "getItem" | "setItem">;

export class StudioHint {
  private seen = false;
  private listeners = new Set<() => void>();

  constructor(private readonly storage: () => HintStorage) {}

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  wanted = (): boolean => {
    if (this.seen) return false;
    try {
      return this.storage().getItem(STUDIO_HINT_KEY) === null;
    } catch {
      return true;
    }
  };

  dismiss = (): void => {
    if (this.seen) return;
    this.seen = true;
    try {
      this.storage().setItem(STUDIO_HINT_KEY, "1");
    } catch {
    }
    for (const listener of this.listeners) listener();
  };
}

export const studioHint = new StudioHint(() => window.localStorage);
