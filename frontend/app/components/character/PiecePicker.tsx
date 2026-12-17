import type { CharacterPiece } from "@/lib/character";

export interface WardrobeEntry {
  name: string;
  slug: string;
  eng?: string;
  icon?: string;
}

export type Wardrobe = Readonly<Record<string, WardrobeEntry>>;

export function pieceHref(piece: CharacterPiece, wardrobe: Wardrobe): string | null {
  const entry = wardrobe[piece.id];
  return entry ? `/clothing/${encodeURIComponent(entry.slug)}` : null;
}
