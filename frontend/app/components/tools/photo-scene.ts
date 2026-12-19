import { useEffect, useMemo, useState } from "react";
import { useCharacter } from "@/app/components/character/character-store";
import type { Motion } from "@/app/components/model/character-scene";
import { resolveAction, type AnimIndex, type ResolvedAction } from "@/lib/character-actions";
import { resolveOutfit, withStarter, type CharacterManifest, type Look } from "@/lib/character";
import { editorApi } from "@/lib/editor-api";
import { hasCharacter } from "@/lib/passport-photo";
import { profileLook } from "@/lib/profile-look";

export function usePhotoLook(
  manifest: CharacterManifest | null,
  skip = false,
): { look: Look | null; starterOutfit: boolean } {
  const saved = useCharacter();
  const own = hasCharacter(saved);
  const [wearing, setWearing] = useState<string[] | null>(null);

  useEffect(() => {
    if (own || skip) return;
    let current = true;
    editorApi
      .blueprintSocial()
      .then((me) => current && setWearing(me.profile?.wearing ?? []))
      .catch(() => current && setWearing([]));
    return () => {
      current = false;
    };
  }, [own, skip]);

  const look = useMemo(() => {
    if (!manifest) return null;
    if (own && saved) return saved;
    if (wearing && wearing.length > 0) return profileLook(manifest, saved, wearing);
    return wearing ? withStarter(manifest, saved) : null;
  }, [manifest, own, saved, wearing]);

  return { look, starterOutfit: !own && wearing !== null && wearing.length === 0 };
}

export function usePhotoMotion(
  manifest: CharacterManifest | null,
  look: Look | null,
  index: AnimIndex | null,
  pose: string | null,
  unavailable: ReadonlySet<string>,
): { motion: Motion | null; resolved: ResolvedAction | null; clipId: string | null; clipBroken: boolean } {
  const worn = useMemo(
    () => (manifest && look ? resolveOutfit(manifest, look).worn.map((entry) => entry.piece) : []),
    [manifest, look],
  );
  const resolved = index ? resolveAction(index, worn, pose) : null;
  const clipId = resolved?.clip?.id ?? null;
  const clipBroken = clipId ? unavailable.has(clipId) : false;
  const motion = useMemo<Motion | null>(
    () =>
      resolved
        ? {
            clip: clipBroken ? null : resolved.clip,
            rest: resolved.rest && !unavailable.has(resolved.rest.id) ? resolved.rest : null,
            still: resolved.still,
            handheldVisible: resolved.handheldVisible,
            playing: Boolean(resolved.clip) && !clipBroken,
          }
        : null,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [index, clipId, clipBroken, resolved?.handheldVisible, resolved?.still, resolved?.rest?.id, unavailable],
  );
  return { motion, resolved, clipId, clipBroken };
}
