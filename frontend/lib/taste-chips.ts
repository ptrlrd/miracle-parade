import type { Locale } from "@/i18n/locales";
import { listEntities } from "@/lib/api";
import type { GiftThing, TasteList } from "@/lib/gift-tastes";
import { tagHref, tagIsShared, tagName, tagTarget, type TagDictionary, type TagSegment } from "@/lib/tags";
import type { Clothing, Field, Furniture, TagId } from "@/types/game-data";

export interface TagPool {
  furniture: readonly Furniture[];
  clothing: readonly Clothing[];
}

const SEGMENTS: readonly TagSegment[] = ["furniture", "clothing"];

export function hasItemList(id: TagId): boolean {
  return tagTarget(id) !== null;
}

export async function tagPool(): Promise<TagPool> {
  const [furniture, clothing] = await Promise.all([listEntities("furniture"), listEntities("clothing")]);
  return { furniture, clothing };
}

function valuesOf(field: Field<TagId[]> | undefined): TagId[] {
  return field?.value ?? [];
}

function present(ids: ReadonlyArray<TagId | null | undefined>): TagId[] {
  return ids.filter((id): id is TagId => Boolean(id));
}

function furnitureTags(entity: Furniture, facet: string): TagId[] {
  if (facet === "color") return valuesOf(entity.colors);
  if (facet === "material") return valuesOf(entity.materials);
  return present([entity.slot?.value, entity.subType?.value, entity.leafType?.value]);
}

function clothingTags(entity: Clothing, facet: string): TagId[] {
  if (facet === "color") return valuesOf(entity.colors);
  if (facet === "material") return valuesOf(entity.materials);
  if (facet === "style") return valuesOf(entity.styles);
  return present([entity.slot?.value, entity.subType?.value]);
}

function countFor(id: TagId, segment: TagSegment, pool: TagPool): number {
  const facet = tagTarget(id, segment)?.facet ?? "";
  return segment === "furniture"
    ? pool.furniture.filter((entity) => furnitureTags(entity, facet).includes(id)).length
    : pool.clothing.filter((entity) => clothingTags(entity, facet).includes(id)).length;
}

export function tasteLists(id: TagId, pool: TagPool | null): TasteList[] {
  const segments = tagIsShared(id) ? SEGMENTS : SEGMENTS.filter((segment) => tagTarget(id)?.segment === segment);
  return segments.flatMap((segment) => {
    const href = tagHref(id, segment);
    if (!href || tagTarget(id, segment)?.segment !== segment) return [];
    const count = pool ? countFor(id, segment, pool) : 0;
    return count > 0 ? [{ segment, href, count }] : [];
  });
}

export function tagThing(id: TagId, dictionary: TagDictionary, locale: Locale, pool: TagPool | null): GiftThing {
  return {
    key: `tag:${id}`,
    name: tagName(dictionary, id, locale),
    lists: tasteLists(id, pool),
  };
}
