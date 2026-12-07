import type { Wardrobe, WardrobeEntry } from "@/app/components/character/PiecePicker";
import type { Locale } from "@/i18n/locales";
import { listEntities } from "@/lib/api";
import { clothingNumber } from "@/lib/character";
import { localize } from "@/lib/localize";

export async function getWardrobe(
  locale: Locale,
  categories?: readonly string[],
): Promise<Wardrobe> {
  const wardrobe: Record<string, WardrobeEntry> = {};
  for (const entity of await listEntities("clothing")) {
    const id = clothingNumber(entity.id);
    if (!id || (categories && !categories.includes(entity.category))) continue;
    wardrobe[id] = {
      name: localize(entity.name, locale),
      slug: entity.slug,
      ...(entity.icon ? { icon: entity.icon } : {}),
    };
  }
  return wardrobe;
}
