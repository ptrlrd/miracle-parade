import type { Locale } from "@/i18n/locales";
import { backendGetRecent, backendUrl } from "@/lib/backend";
import { NO_TAGS, isBlueprintId, readBlueprintTags, type Blueprint, type BlueprintTags } from "@/lib/blueprints";
import { getDataTable } from "@/lib/data-tables";

export async function getBlueprint(id: string): Promise<Blueprint | null> {
  if (!backendUrl() || !isBlueprintId(id)) return null;
  const found = await backendGetRecent<{ blueprint?: Blueprint }>(
    `/api/editor/blueprints/${id.toLowerCase()}`,
  );
  return found?.blueprint ?? null;
}

export async function getBlueprintTags(locale: Locale): Promise<BlueprintTags> {
  if (!backendUrl()) return NO_TAGS;
  try {
    return readBlueprintTags(await getDataTable("minicorner-tags"), locale);
  } catch {
    return NO_TAGS;
  }
}
