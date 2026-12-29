import { useEffect, useMemo, useState } from "react";
import { useCharacterActions } from "@/app/components/character/actions-store";
import { useCharacter } from "@/app/components/character/character-store";
import { useDressRoster } from "@/app/components/character/dress-roster-context";
import { CHARACTER_URL } from "@/app/components/character/manifest-store";
import { useNeighborManifest } from "@/app/components/character/neighbor-manifest-store";
import type { StageSource } from "@/app/components/model/CharacterStage";
import type { Motion } from "@/app/components/model/character-scene";
import { filterIndex, resolveAction, type AnimIndex, type ResolvedAction } from "@/lib/character-actions";
import { resolveOutfit, withStarter, type CharacterManifest, type Look } from "@/lib/character";
import { editorApi } from "@/lib/editor-api";
import { DRESSUP_URL, findDressCharacter } from "@/lib/dress-characters";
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

export interface NeighborScene {
  manifest: CharacterManifest | null;
  index: AnimIndex | null;
  source: StageSource | undefined;
  missing: boolean;
}

export function useNeighborScene(who: string | null): NeighborScene {
  const offered = useDressRoster();
  const character = findDressCharacter(who, offered);
  const state = useNeighborManifest(character);
  const manifest = state.status === "ready" ? state.manifest : null;
  const posed = manifest !== null && manifest.poses.length > 0;
  const actions = useCharacterActions(posed);
  const index = useMemo(() => {
    if (!manifest || !posed || actions.status !== "ready") return null;
    const filtered = filterIndex(actions.index, manifest.poses);
    return filtered.actions.length > 0 ? filtered : null;
  }, [manifest, posed, actions]);
  const source = useMemo<StageSource | undefined>(
    () => (manifest ? { state, base: DRESSUP_URL, clipBase: CHARACTER_URL } : undefined),
    [manifest, state],
  );
  const settled = !posed || actions.status === "missing" || actions.status === "ready";
  return {
    manifest: settled ? manifest : null,
    index,
    source: settled ? source : undefined,
    missing: character === null || state.status === "missing",
  };
}
