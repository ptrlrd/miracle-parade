import type { Wardrobe, WardrobeEntry } from "@/app/components/character/PiecePicker";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/locales";
import { listEntities } from "@/lib/api";
import { clothingNumber } from "@/lib/character";
import { localize } from "@/lib/localize";
import type { Localized } from "@/types/game-data";

export interface SetEntry {
  name: string;
  eng?: string;
}

export type SetNames = Readonly<Record<string, SetEntry>>;

export interface StudioCatalog {
  wardrobe: Wardrobe;
  sets: SetNames;
  counts: { pieces: number; sets: number };
}

function named(text: Localized | undefined, locale: Locale): SetEntry {
  const name = localize(text, locale);
  const eng = localize(text, DEFAULT_LOCALE);
  return eng && eng !== name ? { name, eng } : { name };
}

export async function getWardrobe(
  locale: Locale,
  categories?: readonly string[],
  withEnglish = false,
): Promise<Wardrobe> {
  const wardrobe: Record<string, WardrobeEntry> = {};
  for (const entity of await listEntities("clothing")) {
    const id = clothingNumber(entity.id);
    if (!id || (categories && !categories.includes(entity.category))) continue;
    const { name, eng } = named(entity.name, locale);
    wardrobe[id] = {
      name,
      slug: entity.slug,
      ...(withEnglish && eng ? { eng } : {}),
      ...(entity.icon ? { icon: entity.icon } : {}),
    };
  }
  return wardrobe;
}

export async function getStudioCatalog(locale: Locale): Promise<StudioCatalog> {
  const [wardrobe, sets] = await Promise.all([
    getWardrobe(locale, undefined, true),
    listEntities("outfit-set"),
  ]);
  const names: Record<string, SetEntry> = {};
  for (const set of sets) names[set.slug] = named(set.name, locale);
  return {
    wardrobe,
    sets: names,
    counts: { pieces: Object.keys(wardrobe).length, sets: sets.length },
  };
}
