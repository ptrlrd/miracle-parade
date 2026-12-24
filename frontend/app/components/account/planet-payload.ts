import { readCharacter } from "@/app/components/character/character-store";
import { readDaily } from "@/app/components/daily/daily-store";
import { readMyPlanet, readPlanetName } from "@/app/components/planet/my-planet";
import type { PlanetDetails } from "./planet-changes";
import { readPlayer } from "./player-store";

export function planetPayload(): PlanetDetails {
  const character = readCharacter();
  return {
    name: readPlanetName(),
    galaxy: readMyPlanet(),
    daily: readDaily(),
    ...(character ? { character } : {}),
    player: readPlayer(),
  };
}
