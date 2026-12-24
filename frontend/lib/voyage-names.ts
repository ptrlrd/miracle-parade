const SHARE = 0.55;
const SEPARATOR = /[\s-]+/;

function edges(name: string): { first: string; last: string } {
  const parts = name.trim().split(SEPARATOR);
  return { first: parts[0].toLowerCase(), last: parts[parts.length - 1].toLowerCase() };
}

function commonToken(names: readonly string[], pick: "first" | "last"): string | null {
  const counts = new Map<string, number>();
  for (const name of names) {
    if (name.trim().split(SEPARATOR).length < 2) continue;
    const token = edges(name)[pick];
    counts.set(token, (counts.get(token) ?? 0) + 1);
  }
  const [best] = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  return best && best[1] >= Math.ceil(names.length * SHARE) ? best[0] : null;
}

function drop(name: string, token: string | null, pick: "first" | "last"): string {
  if (!token) return name;
  const parts = name.trim().split(SEPARATOR);
  if (parts.length < 2 || edges(name)[pick] !== token) return name;
  const trimmed = name.trim();
  const rest =
    pick === "last"
      ? trimmed.slice(0, trimmed.length - parts[parts.length - 1].length).replace(/[\s-]+$/, "")
      : trimmed.slice(parts[0].length).replace(/^[\s-]+/, "");
  return rest;
}

export function labelNames(names: readonly string[]): Map<string, string> {
  const last = commonToken(names, "last");
  const first = commonToken(names, "first");
  return new Map(names.map((name) => [name, drop(drop(name, last, "last"), first, "first")]));
}
