const LABELED = /^(.{1,30}?)\s*[:：]\s*(\S.*)$/u;

export interface SharedPrefix {
  label: string;
  names: string[];
}

export function sharedPrefix(names: readonly string[]): SharedPrefix | null {
  if (names.length < 2) return null;
  const parts = names.map((name) => LABELED.exec(name));
  const label = parts[0]?.[1];
  if (!label) return null;
  const key = label.toLocaleLowerCase();
  if (!parts.every((part) => part && part[1].toLocaleLowerCase() === key)) return null;
  return { label, names: parts.map((part) => part?.[2] ?? "") };
}
