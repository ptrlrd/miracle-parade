import type { Entity } from "@/types/game-data";

export type SetKind = "furniture-set" | "outfit-set";

export function buyTotal(pieces: readonly Entity[]): number | null {
  if (pieces.length === 0) return null;
  let total = 0;
  for (const piece of pieces) {
    const price = piece.kind === "furniture" ? (piece.buyPrice?.value ?? null) : null;
    if (price === null) return null;
    total += price;
  }
  return total;
}

function plainName(name: string | undefined): string {
  return (name ?? "").trim().toLowerCase();
}

export function setPage(
  sets: readonly Entity[],
  kind: SetKind,
  englishName: string | undefined,
  alone: boolean,
): Entity | undefined {
  const candidates = sets.filter((set) => set.kind === kind);
  const wanted = plainName(englishName);
  const named = wanted
    ? candidates.find((set) => plainName(set.name.eng) === wanted)
    : undefined;
  return named ?? (alone && candidates.length === 1 ? candidates[0] : undefined);
}
