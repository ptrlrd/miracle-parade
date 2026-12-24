export const FISH_CLASSES: ReadonlySet<string> = new Set(["freshwater fish", "saltwater fish"]);
export const SEAFOOD_CLASSES: ReadonlySet<string> = new Set(["shrimp", "lobster", "crab", "shellfish", "sea urchin"]);

export function extraCreatureClasses(own: string): string[] {
  return [...(FISH_CLASSES.has(own) ? ["fish"] : []), ...(SEAFOOD_CLASSES.has(own) ? ["seafood"] : [])];
}
