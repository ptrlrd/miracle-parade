import type { VoyageThing, VoyageZone } from "@/app/components/tools/VoyageGuide";

export interface KindSummary {
  kindKey: string;
  kind: string;
  islets: string[];
  specialties: VoyageThing[];
  creatureCount: number;
}

function uniqueThings(things: VoyageThing[]): VoyageThing[] {
  const seen = new Set<string>();
  return things.filter((thing) => {
    const key = thing.href ?? thing.name;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function summarizeKinds(zones: readonly VoyageZone[]): KindSummary[] {
  const order: string[] = [];
  const byKind = new Map<string, VoyageZone["islets"]>();
  for (const islet of zones.flatMap((zone) => zone.islets)) {
    if (!byKind.has(islet.kindKey)) {
      order.push(islet.kindKey);
      byKind.set(islet.kindKey, []);
    }
    byKind.get(islet.kindKey)?.push(islet);
  }
  return order.map((kindKey) => {
    const islets = byKind.get(kindKey) ?? [];
    return {
      kindKey,
      kind: islets[0].kind,
      islets: [...new Set(islets.map((islet) => islet.name))],
      specialties: uniqueThings(islets.flatMap((islet) => islet.specialties)),
      creatureCount: uniqueThings(islets.flatMap((islet) => islet.creatures)).length,
    };
  });
}
