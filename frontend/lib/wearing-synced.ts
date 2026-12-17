const SYNCED_KEY = "mp-wearing-sync";

export function readSynced(): string | null {
  try {
    return window.localStorage.getItem(SYNCED_KEY);
  } catch {
    return null;
  }
}

export function writeSynced(signature: string): void {
  try {
    window.localStorage.setItem(SYNCED_KEY, signature);
  } catch {
  }
}
