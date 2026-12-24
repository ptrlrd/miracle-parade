const SYNCED_KEY = "mp-wearing-sync";

export function readSynced(): string | null {
  try {
    return window.localStorage.getItem(SYNCED_KEY);
  } catch {
    return null;
  }
}

export function forgetSynced(): void {
  try {
    window.localStorage.removeItem(SYNCED_KEY);
  } catch {
  }
}

export function wearingSettled(signature: string | null): boolean {
  const stored = readSynced();
  return stored === null || signature === null || stored === signature;
}

export function writeSynced(signature: string): void {
  try {
    window.localStorage.setItem(SYNCED_KEY, signature);
  } catch {
  }
}
