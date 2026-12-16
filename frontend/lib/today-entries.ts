import type { TodayEntry } from "@/app/components/home/today";
import type { Locale } from "@/i18n/locales";
import { listEntities, resolveRefs } from "@/lib/api";
import { localize } from "@/lib/localize";
import { artSource } from "@/lib/placeholder-art";
import type { EntityRef } from "@/types/game-data";

export async function getTodayEntries(locale: Locale): Promise<TodayEntry[]> {
  const [critters, forage] = await Promise.all([listEntities("critter"), listEntities("forage")]);
  const placeNames = async (refs: EntityRef<"planetoid">[]) =>
    (await resolveRefs(refs)).map((planetoid) => localize(planetoid.name, locale));
  const entries: TodayEntry[] = [
    ...(await Promise.all(
      critters.map(async (critter) => ({
        art: artSource(critter),
        kind: critter.kind,
        slug: critter.slug,
        name: localize(critter.name, locale),
        catalogNo: critter.catalogNo,
        rarity: critter.rarity.value,
        price: critter.sellPrice.value,
        rules: await Promise.all(
          critter.spawn.map(async (rule) => ({
            places: await placeNames(rule.biomes),
            seasons: rule.seasons,
            hours: rule.hours,
            weather: rule.weather,
          })),
        ),
      })),
    )),
    ...(await Promise.all(
      forage.map(async (item) => ({
        art: artSource(item),
        kind: item.kind,
        slug: item.slug,
        name: localize(item.name, locale),
        catalogNo: item.catalogNo,
        price: item.sellPrice.value,
        rules: [{ places: await placeNames(item.locations), seasons: item.seasons }],
      })),
    )),
  ];
  return entries.sort((a, b) => a.catalogNo - b.catalogNo);
}
