import { setCharacter } from "@/app/components/character/character-store";
import { setPlayer } from "@/app/components/account/player-store";
import { setPlanetName } from "@/app/components/planet/my-planet";
import type { Look } from "@/lib/character";
import type { ClaimedPassport } from "@/lib/editor-api";
import { readPlayerProfile } from "@/lib/player-profile";

export function applyClaim(answer: ClaimedPassport): void {
  if (answer.character) setCharacter(answer.character);
  setPlanetName(answer.planetName);
  setPlayer(readPlayerProfile(answer.player));
}

function hasPieces(look: Look | null): boolean {
  return look !== null && Object.keys(look.pieces).length > 0;
}

export function replacesOutfit(passportLook: Look | null, savedLook: Look | null): boolean {
  return hasPieces(passportLook) && hasPieces(savedLook);
}
