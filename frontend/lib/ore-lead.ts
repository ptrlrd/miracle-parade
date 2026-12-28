import type { Where } from "@/lib/where";
import type { Localized } from "@/types/game-data";

const EVERY_HIT = 100;
const HIT_COUNT = /\s*[(（]×\d+[)）]\s*$/u;

export interface OreLead {
  deposits: Localized[];
  chance: number;
  everyHit: boolean;
  otherBest: number | null;
}

function withoutHitCount(name: Localized): Localized {
  return Object.fromEntries(Object.entries(name).map(([locale, text]) => [locale, text?.replace(HIT_COUNT, "")]));
}

export function oreLead(where: Pick<Where, "droppedBy"> | null | undefined): OreLead | null {
  const best = new Map<string, { name: Localized; chance: number }>();
  for (const source of where?.droppedBy ?? []) {
    if (source.method !== "mine" || source.chance === null || source.chance <= 0) continue;
    const name = withoutHitCount(source.name);
    const key = name.eng ?? "";
    const held = best.get(key);
    if (!held || source.chance > held.chance) best.set(key, { name, chance: source.chance });
  }
  const found = [...best.values()];
  if (found.length === 0) return null;
  const sure = found.filter((each) => each.chance >= EVERY_HIT);
  if (sure.length === 0) {
    const top = found.reduce((held, each) => (each.chance > held.chance ? each : held));
    return { deposits: [top.name], chance: top.chance, everyHit: false, otherBest: null };
  }
  const others = found.filter((each) => each.chance < EVERY_HIT).map((each) => each.chance);
  return {
    deposits: sure.map((each) => each.name),
    chance: EVERY_HIT,
    everyHit: true,
    otherBest: others.length > 0 ? Math.max(...others) : null,
  };
}
