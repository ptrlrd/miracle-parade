import type { Locale } from "@/i18n/locales";
import { listEntities } from "@/lib/api";
import { backendGetRecent, backendUrl } from "@/lib/backend";
import type { BlueprintPage } from "@/lib/blueprints";
import type { TopCatch } from "@/lib/editor-api";
import { withSetIcon } from "@/lib/set-art";
import type { OutfitSet } from "@/types/game-data";

const IDEAS = 6;

async function firstOf<T>(path: string): Promise<T | null> {
  if (!backendUrl()) return null;
  try {
    return await backendGetRecent<T>(path);
  } catch {
    return null;
  }
}

export async function firstRecords(locale: Locale): Promise<TopCatch[] | null> {
  const found = await firstOf<{ records: TopCatch[] }>("/api/editor/records/top");
  return (
    found?.records.map((record) => {
      const { eng, [locale]: own } = record.creature.name;
      return { ...record, creature: { ...record.creature, name: { ...(eng ? { eng } : {}), ...(own ? { [locale]: own } : {}) } } };
    }) ?? null
  );
}

export async function firstOutfits(): Promise<BlueprintPage | null> {
  return firstOf<BlueprintPage>("/api/editor/blueprints/list?kind=outfit");
}

export async function outfitIdeas(locale: Locale): Promise<OutfitSet[]> {
  const sets = await listEntities("outfit-set", { locale }).catch(() => []);
  return Promise.all(sets.slice(0, IDEAS).map(withSetIcon));
}
