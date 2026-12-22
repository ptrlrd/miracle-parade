import type { Entity } from "@/types/game-data";

function priceOf(entity: Entity | null): number | null {
  if (!entity || !("sellPrice" in entity)) return null;
  const price = entity.sellPrice?.value;
  return typeof price === "number" && Number.isFinite(price) ? price : null;
}

export function materialsWorth(
  lines: readonly { qty: number }[],
  found: readonly (Entity | null)[],
): number | null {
  if (lines.length === 0 || lines.length !== found.length) return null;
  let total = 0;
  for (const [at, line] of lines.entries()) {
    const price = priceOf(found[at]);
    if (price === null || !Number.isFinite(line.qty) || line.qty <= 0) return null;
    total += price * line.qty;
  }
  return total;
}
