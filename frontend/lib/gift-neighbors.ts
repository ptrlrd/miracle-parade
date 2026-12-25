import type { Locale } from "@/i18n/locales";
import { listEntities, resolveRefs } from "@/lib/api";
import { entityHref } from "@/lib/entity-links";
import type { PlanNeighbor } from "@/lib/gift-plan";
import { ALSO_DISLIKES, ALSO_LIKES, tasteThings, type GiftThing } from "@/lib/gift-tastes";
import { localize } from "@/lib/localize";
import { artSource } from "@/lib/placeholder-art";
import { tagDictionary, tagsOf } from "@/lib/tags";
import { tagThing, type TagPool } from "@/lib/taste-chips";
import type { Entity, EntityRef, Localized } from "@/types/game-data";

const REF_BATCH = 150;

async function entitiesFor(refs: EntityRef[]): Promise<Map<string, Entity>> {
  const unique = [...new Map(refs.map((ref) => [ref.id, ref])).values()];
  const batches: EntityRef[][] = [];
  for (let at = 0; at < unique.length; at += REF_BATCH) {
    batches.push(unique.slice(at, at + REF_BATCH));
  }
  const found = await Promise.all(batches.map((batch) => resolveRefs(batch)));
  return new Map(found.flat().map((entity) => [entity.id, entity]));
}

export async function loadGiftNeighbors(locale: Locale, pool: TagPool | null = null): Promise<PlanNeighbor[]> {
  const [list, dictionary] = await Promise.all([listEntities("neighbor"), tagDictionary()]);
  const entities = await entitiesFor(
    list.flatMap((neighbor) => [
      ...(neighbor.lovedGifts ?? []),
      ...(neighbor.likedGifts ?? []),
      ...(neighbor.dislikedGifts ?? []),
    ]),
  );
  const things = (refs: readonly EntityRef[] | undefined): GiftThing[] =>
    (refs ?? []).flatMap((ref) => {
      const entity = entities.get(ref.id);
      return entity
        ? [
            {
              key: entity.id,
              name: localize(entity.name, locale),
              href: entityHref(entity),
              art: artSource(entity),
            },
          ]
        : [];
    });
  const read = (text: Localized) => localize(text, locale);
  const tagThings = (ids: readonly string[]): GiftThing[] => ids.map((id) => tagThing(id, dictionary, locale, pool));

  return list.map((neighbor) => ({
    id: neighbor.id,
    slug: neighbor.slug,
    name: localize(neighbor.name, locale),
    href: entityHref(neighbor),
    art: artSource(neighbor),
    loved: things(neighbor.lovedGifts),
    liked: things(neighbor.likedGifts),
    alsoLikes: tasteThings(neighbor.extra, ALSO_LIKES, read),
    disliked: things(neighbor.dislikedGifts),
    alsoDislikes: tasteThings(neighbor.extra, ALSO_DISLIKES, read),
    likedTags: tagThings(tagsOf(neighbor.likedTags)),
    dislikedTags: tagThings(tagsOf(neighbor.dislikedTags)),
    likedTagIds: tagsOf(neighbor.likedTags),
    dislikedTagIds: tagsOf(neighbor.dislikedTags),
    giftable: neighbor.role !== "npc",
    noProfile: neighbor.giftProfile?.value === "none",
  }));
}
