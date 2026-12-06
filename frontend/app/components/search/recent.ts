const KEY = "mp-recent-searches";
const MAX = 6;

export function readRecent(): string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string" && x.length > 0).slice(0, MAX)
      : [];
  } catch {
    return [];
  }
}

function write(list: string[]): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
  }
}

export function rememberSearch(query: string): string[] {
  const q = query.trim();
  if (!q) return readRecent();
  const next = [q, ...readRecent().filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, MAX);
  write(next);
  return next;
}

export function clearRecent(): void {
  write([]);
}
