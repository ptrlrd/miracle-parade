let current: string | null = null;
const listeners = new Set<() => void>();

export function setSyncedUser(userId: string | null): void {
  if (current === userId) return;
  current = userId;
  listeners.forEach((listener) => listener());
}

export function getSyncedUser(): string | null {
  return current;
}

export function subscribeSyncedUser(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function isSyncedFor(userId: string | null, synced: string | null): boolean {
  return userId !== null && userId === synced;
}
