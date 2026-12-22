import { backendGetShared, backendUrl } from "@/lib/backend";
import type { Locale } from "@/i18n/locales";
import { localize } from "@/lib/localize";
import type { Field, Tag, TagId } from "@/types/game-data";

export type TagDictionary = ReadonlyMap<TagId, Tag>;

export interface TagTarget {
  segment: "clothing" | "furniture";
  facet: string;
  value: string;
}

const FACETS: Readonly<Record<string, TagTarget["segment"] | undefined>> = {
  style: "clothing",
  clothing: "clothing",
  color: "furniture",
  material: "furniture",
  furniture: "furniture",
};

const FACET_KEYS: Readonly<Record<string, string>> = {
  style: "style",
  clothing: "type",
  color: "color",
  material: "material",
  furniture: "kind",
};

export async function listTags(): Promise<Tag[]> {
  if (!backendUrl()) return [];
  return (await backendGetShared<Tag[]>("/api/tags")) ?? [];
}

export async function tagDictionary(): Promise<TagDictionary> {
  return new Map((await listTags()).map((tag) => [tag.id, tag]));
}

export function tagSlug(id: TagId): string {
  return id.slice(id.indexOf(":") + 1);
}

export function tagFamily(id: TagId): string {
  return id.slice(0, Math.max(id.indexOf(":"), 0));
}

export type TagSegment = TagTarget["segment"];

export function tagIsShared(id: TagId): boolean {
  const family = tagFamily(id);
  return family === "color" || family === "material";
}

export function tagTarget(id: TagId, prefer?: TagSegment): TagTarget | null {
  const family = tagFamily(id);
  const segment = tagIsShared(id) && prefer ? prefer : FACETS[family];
  const facet = FACET_KEYS[family];
  return segment && facet ? { segment, facet, value: tagSlug(id) } : null;
}

export function tagHref(id: TagId, prefer?: TagSegment): string | null {
  const target = tagTarget(id, prefer);
  return target ? `/${target.segment}?${target.facet}=${encodeURIComponent(target.value)}` : null;
}

export function tagName(dictionary: TagDictionary, id: TagId, locale: Locale): string {
  const tag = dictionary.get(id);
  return tag ? localize(tag.name, locale) : tagSlug(id).replace(/-/g, " ");
}

export function tagsOf(field: Field<TagId[]> | undefined): TagId[] {
  return field?.value ?? [];
}

export function carriedTags(entity: {
  slot?: Field<TagId>;
  subType?: Field<TagId>;
  leafType?: Field<TagId>;
  colors?: Field<TagId[]>;
  materials?: Field<TagId[]>;
  styles?: Field<TagId[]>;
}): TagId[] {
  const own = [entity.slot?.value, entity.subType?.value, entity.leafType?.value].filter(
    (id): id is TagId => Boolean(id),
  );
  return [...own, ...tagsOf(entity.colors), ...tagsOf(entity.materials), ...tagsOf(entity.styles)];
}

export function typeLine(
  entity: { slot?: Field<TagId>; subType?: Field<TagId>; leafType?: Field<TagId> },
  dictionary: TagDictionary,
  locale: Locale,
): string {
  const ids = [entity.slot?.value, entity.subType?.value, entity.leafType?.value].filter(
    (id): id is TagId => Boolean(id),
  );
  const names = ids.map((id) => tagName(dictionary, id, locale));
  return names.filter((name, at) => names.indexOf(name) === at).join(" · ");
}
