"use client";

import { useMemo, type ReactNode } from "react";
import { useCharacterActions } from "@/app/components/character/actions-store";
import type { Wardrobe } from "@/app/components/character/PiecePicker";
import type { CharacterManifest } from "@/lib/character";
import { filterIndex } from "@/lib/character-actions";
import type { DressPerson } from "@/lib/dress-characters";
import { withNeighborSets } from "@/lib/neighbor-sets";
import type { PieceOffers } from "@/lib/piece-offers";
import type { SetNames } from "@/lib/wardrobe";
import { StudioApp } from "./StudioApp";

export function NeighborStudio({
  manifest: published,
  person,
  wardrobe,
  sets,
  offers,
  picker,
  search,
}: {
  manifest: CharacterManifest;
  person: DressPerson;
  wardrobe: Wardrobe;
  sets: SetNames;
  offers: PieceOffers;
  picker: ReactNode;
  search: string;
}) {
  const manifest = useMemo(() => withNeighborSets(published, sets), [published, sets]);
  const posed = manifest.poses.length > 0;
  const actions = useCharacterActions(posed);
  const index = useMemo(() => {
    if (!posed || actions.status !== "ready") return null;
    const filtered = filterIndex(actions.index, manifest.poses, { keepIdle: true });
    return filtered.actions.length > 0 ? filtered : null;
  }, [posed, actions, manifest.poses]);
  const settled = !posed || actions.status === "missing" || (actions.status === "ready" && index === null);
  return (
    <StudioApp
      manifest={manifest}
      wardrobe={wardrobe}
      sets={sets}
      offers={offers}
      picker={picker}
      search={search}
      person={person}
      saved={null}
      index={index}
      actionsMissing={settled}
      unknownWho={false}
      onApply={null}
    />
  );
}
