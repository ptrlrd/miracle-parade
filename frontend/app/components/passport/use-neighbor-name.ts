import { usePieceIndex } from "@/app/components/blueprints/BlueprintParts";
import { portraitRef } from "@/lib/passport-neighbor";

export function titled(slug: string): string {
  return slug.charAt(0).toUpperCase() + slug.slice(1);
}

export function useNeighborName(who: string | null): string {
  const index = usePieceIndex();
  if (!who) return "";
  const ref = portraitRef(who);
  return (ref && index?.get(ref)?.name) || titled(who);
}
