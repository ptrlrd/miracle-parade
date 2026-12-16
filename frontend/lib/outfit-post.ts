import {
  clothingNumber,
  colorsOf,
  lookFromParams,
  unpackLook,
  wear,
  type CharacterManifest,
  type Look,
} from "./character";

export interface DressedLook {
  look: Look;
  worn: number;
  skipped: number;
}

export function dressInPieces(manifest: CharacterManifest, base: Look | null, refs: readonly string[]): DressedLook {
  const bodySlots = new Set(manifest.slots.filter((slot) => slot.bodyLook).map((slot) => slot.id));
  let picks: Record<string, number> = Object.fromEntries(
    Object.entries(base?.pieces ?? {}).filter(([slot, id]) => bodySlots.has(slot) && String(id) in manifest.pieces),
  );
  let worn = 0;
  let skipped = 0;
  for (const ref of new Set(refs)) {
    const id = clothingNumber(ref);
    if (id === null || !(String(id) in manifest.pieces)) {
      skipped += 1;
      continue;
    }
    picks = wear(manifest, picks, id);
    worn += 1;
  }
  return { look: { pieces: picks, ...colorsOf(base) }, worn, skipped };
}

export function characterForPost(
  manifest: CharacterManifest,
  saved: Look | null,
  post: { look: string; pieces: readonly { ref: string }[] },
): Look | null {
  const packed = post.look ? unpackLook(post.look) : null;
  if (packed) {
    const ids = packed.ids.filter((id) => String(id) in manifest.pieces);
    if (ids.length === 0 && Object.keys(packed.colors).length === 0) return null;
    return lookFromParams(manifest, saved, { ids, colors: packed.colors, full: packed.full });
  }
  const dressed = dressInPieces(
    manifest,
    saved,
    post.pieces.map((piece) => piece.ref),
  );
  return dressed.worn > 0 ? dressed.look : null;
}
