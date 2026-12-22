export interface NotePlanet {
  id: string;
  slug: string;
  name: string;
}

export type NoteMode = "none" | "mine" | "pick";

export function noteMode(
  planets: readonly NotePlanet[],
  mine: string,
  hidden: boolean,
  active: readonly string[],
): NoteMode {
  if (hidden || planets.length === 0) return "none";
  const chosen = planets.find((p) => active.includes(p.slug) || active.includes(p.id));
  const saved = planets.find((p) => p.id === mine);
  if (saved) return chosen?.id === saved.id ? "none" : "mine";
  return chosen ? "none" : "pick";
}

export function planetSearch(search: string, slug: string): string {
  const params = new URLSearchParams(search);
  params.delete("planet");
  params.append("planet", slug);
  return params.toString();
}
