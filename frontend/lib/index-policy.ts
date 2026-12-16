export const UNINDEXED_SECTIONS: readonly string[] = [
  "clothing",
  "items",
  "furniture-sets",
  "outfit-sets",
  "news",
];

export const UNINDEXED_ROBOTS = { index: false, follow: true } as const;

export function isIndexedPath(path: string): boolean {
  const parts = path.split(/[?#]/)[0].split("/").filter(Boolean);
  return !(parts.length >= 2 && UNINDEXED_SECTIONS.includes(parts[0]));
}

export function robotsFor(path: string): typeof UNINDEXED_ROBOTS | undefined {
  return isIndexedPath(path) ? undefined : UNINDEXED_ROBOTS;
}
