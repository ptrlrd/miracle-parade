export interface Kept<T> {
  get: (key: string) => T | undefined;
  set: (key: string, value: T) => void;
}

export function keepRecent<T>(most: number, maxAgeMs = Infinity): Kept<T> {
  const entries = new Map<string, { at: number; value: T }>();
  return {
    get(key) {
      const found = entries.get(key);
      if (!found) return undefined;
      entries.delete(key);
      if (Date.now() - found.at >= maxAgeMs) return undefined;
      entries.set(key, found);
      return found.value;
    },
    set(key, value) {
      entries.delete(key);
      entries.set(key, { at: Date.now(), value });
      while (entries.size > most) entries.delete(entries.keys().next().value!);
    },
  };
}
