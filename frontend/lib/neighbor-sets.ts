import type { CharacterManifest, CharacterSet } from "@/lib/character";
import type { SetNames } from "@/lib/wardrobe";

const FEWEST_PIECES = 2;

export function neighborSets(manifest: CharacterManifest, sets: SetNames): CharacterSet[] {
  return Object.entries(sets)
    .map(([slug, set]) => ({
      slug,
      name: { eng: set.eng ?? set.name },
      pieces: set.pieces.filter((id) => manifest.pieces[String(id)]?.starter === false),
      total: set.pieces.length,
    }))
    .filter((set) => set.pieces.length >= FEWEST_PIECES)
    .sort((a, b) => b.pieces.length / b.total - a.pieces.length / a.total || b.pieces.length - a.pieces.length);
}

export function withNeighborSets(manifest: CharacterManifest, sets: SetNames): CharacterManifest {
  return { ...manifest, sets: neighborSets(manifest, sets), ownClothes: true };
}
