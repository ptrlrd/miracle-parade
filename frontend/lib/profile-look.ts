import { clothingNumber, readLook, type CharacterManifest, type Look } from "@/lib/character";
import { dressInPieces } from "@/lib/outfit-post";

export function wornPieceRefs(wearing: readonly string[]): string[] {
  return wearing.filter((ref) => clothingNumber(ref) !== null);
}

export function showsCharacter(wearing: readonly string[]): boolean {
  return wornPieceRefs(wearing).length > 0;
}

export function profileLook(manifest: CharacterManifest, body: unknown, wearing: readonly string[]): Look | null {
  const dressed = dressInPieces(manifest, readLook(body), wearing);
  return dressed.worn > 0 ? dressed.look : null;
}
