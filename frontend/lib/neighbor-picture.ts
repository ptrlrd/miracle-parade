import type { IndexEntry } from "@/lib/search-index";
import { fullIcon } from "@/lib/site";

export function hasNeighborPicture(icon: string | null | undefined): boolean {
  if (!icon) return false;
  return fullIcon(icon) !== null || /^https:\/\/.+\.(?:png|jpe?g)$/i.test(icon);
}

export function canPickEntry(entry: IndexEntry): boolean {
  return entry.kind !== "neighbor" || hasNeighborPicture(entry.icon);
}

export function pickableRefs(refs: readonly string[], index: ReadonlyMap<string, IndexEntry> | null): string[] {
  if (!index) return [...refs];
  return refs.filter((ref) => {
    const entry = index.get(ref);
    return !entry || canPickEntry(entry);
  });
}
