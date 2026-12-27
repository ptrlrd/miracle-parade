import { editorApi, type IsletChoice } from "@/lib/editor-api";
import { tierChances } from "@/lib/islet-specialties";
import type { IsletMap, IsletMapUp, IsletSpot } from "@/types/game-data";

export interface Loaded {
  id: string;
  name: IsletChoice["name"];
  map: IsletMap;
  up: IsletMapUp;
  spots: IsletSpot[];
  oneTier: boolean;
}

export async function loadIslet(id: string): Promise<Loaded> {
  const entity = await editorApi.entity(id);
  if (entity.kind !== "islet" || !entity.map) throw new Error("no map");
  const tiers = entity.tiers?.eng ?? "";
  return {
    id,
    name: entity.name,
    map: entity.map,
    up: entity.mapUp?.value ?? { degrees: 0, confirmed: false },
    spots: entity.spots ?? [],
    oneTier: tiers !== "" && tierChances(tiers).length === 0,
  };
}
