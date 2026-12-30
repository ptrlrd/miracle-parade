import { usePieceIndex } from "@/app/components/blueprints/BlueprintParts";
import { useDressRoster } from "@/app/components/character/dress-roster-context";
import { portraitRef } from "@/lib/passport-neighbor";

export function titled(slug: string): string {
  return slug.charAt(0).toUpperCase() + slug.slice(1);
}

export function useNeighborName(who: string | null): string {
  const index = usePieceIndex();
  const offered = useDressRoster();
  if (!who) return "";
  const ref = portraitRef(who, offered);
  return (ref && index?.get(ref)?.name) || titled(who);
}
