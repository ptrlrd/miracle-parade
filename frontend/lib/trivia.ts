import type { DataTable } from "@/lib/data-tables";
import { TRIVIA_HREF } from "@/lib/entity-links";

export { TRIVIA_HREF };

export const TRIVIA_TABLE = "creature-trivia";

export function triviaCount(table: DataTable | null | undefined): number {
  return (table?.sections ?? []).reduce((sum, section) => sum + section.rows.length, 0);
}

export function triviaHref(slug?: string): string {
  return slug ? `${TRIVIA_HREF}#${slug}` : TRIVIA_HREF;
}
