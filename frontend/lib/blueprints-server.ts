import type { Locale } from "@/i18n/locales";
import { backendGetRecent, backendUrl } from "@/lib/backend";
import {
  NO_TAGS,
  isBlueprintId,
  isHandle,
  readBlueprintTags,
  type Blueprint,
  type BlueprintDetail,
  type BlueprintTags,
  type CollectionPage,
  type CreatorPage,
} from "@/lib/blueprints";
import { getDataTable } from "@/lib/data-tables";

export async function getBlueprint(id: string): Promise<BlueprintDetail | null> {
  if (!backendUrl() || !isBlueprintId(id)) return null;
  const found = await backendGetRecent<{ blueprint?: BlueprintDetail }>(
    `/api/editor/blueprints/${id.toLowerCase()}`,
  );
  return found?.blueprint ?? null;
}

export async function getCreatorPage(handle: string): Promise<CreatorPage | null> {
  const clean = handle.toLowerCase();
  if (!backendUrl() || !isHandle(clean)) return null;
  return (await backendGetRecent<CreatorPage>(`/api/editor/blueprints/creators/${clean}`)) ?? null;
}

export async function getCollection(id: string): Promise<CollectionPage | null> {
  if (!backendUrl() || !isBlueprintId(id)) return null;
  return (await backendGetRecent<CollectionPage>(`/api/editor/blueprints/collections/${id.toLowerCase()}`)) ?? null;
}

export async function getBlueprintPicks(): Promise<Blueprint[]> {
  if (!backendUrl()) return [];
  try {
    return (await backendGetRecent<{ blueprints?: Blueprint[] }>("/api/editor/blueprints/picks"))?.blueprints ?? [];
  } catch {
    return [];
  }
}

export async function getBlueprintTags(locale: Locale): Promise<BlueprintTags> {
  if (!backendUrl()) return NO_TAGS;
  try {
    return readBlueprintTags(await getDataTable("minicorner-tags"), locale);
  } catch {
    return NO_TAGS;
  }
}
