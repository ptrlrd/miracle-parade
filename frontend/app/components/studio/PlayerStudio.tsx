"use client";

import type { ReactNode } from "react";
import { useCharacterActions } from "@/app/components/character/actions-store";
import { setCharacter, useCharacter } from "@/app/components/character/character-store";
import type { Wardrobe } from "@/app/components/character/PiecePicker";
import type { CharacterManifest } from "@/lib/character";
import type { PieceOffers } from "@/lib/piece-offers";
import type { SetNames } from "@/lib/wardrobe";
import { StudioApp } from "./StudioApp";

export function PlayerStudio({
  manifest,
  wardrobe,
  sets,
  offers,
  picker,
  search,
  unknownWho,
}: {
  manifest: CharacterManifest;
  wardrobe: Wardrobe;
  sets: SetNames;
  offers: PieceOffers;
  picker: ReactNode;
  search: string;
  unknownWho: boolean;
}) {
  const saved = useCharacter();
  const actions = useCharacterActions();
  return (
    <StudioApp
      manifest={manifest}
      wardrobe={wardrobe}
      sets={sets}
      offers={offers}
      picker={picker}
      search={search}
      person={null}
      saved={saved}
      index={actions.status === "ready" ? actions.index : null}
      actionsMissing={actions.status === "missing"}
      unknownWho={unknownWho}
      onApply={setCharacter}
    />
  );
}
