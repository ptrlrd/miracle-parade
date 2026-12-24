import type { NextRequest } from "next/server";
import { DEFAULT_LOCALE, isLocale } from "@/i18n/locales";
import { resolveRefs } from "@/lib/api";
import { entityHref } from "@/lib/entity-links";
import { localize } from "@/lib/localize";
import { artSource, type ArtSource } from "@/lib/placeholder-art";
import {
  ENTITY_KINDS,
  type EntityKind,
  type EntityRef,
} from "@/types/game-data";

const MOST = 4000;
const BATCH = 150;
const CONTROL = /\p{Cc}/u;

export interface FoundItem {
  id: string;
  kind: EntityKind;
  name: string;
  href: string;
  art: ArtSource;
}

function refOf(id: unknown): EntityRef | null {
  if (typeof id !== "string" || id.length > 80 || CONTROL.test(id)) return null;
  const kind = id.split(".")[0] as EntityKind;
  return ENTITY_KINDS.includes(kind) ? { kind, id } : null;
}

export async function POST(request: NextRequest) {
  const body: unknown = await request.json().catch(() => null);
  const given =
    body && typeof body === "object"
      ? (body as { ids?: unknown; lang?: unknown })
      : {};
  const locale = isLocale(given.lang) ? given.lang : DEFAULT_LOCALE;
  const ids = Array.isArray(given.ids) ? given.ids.slice(0, MOST) : [];
  const refs = ids.map(refOf).filter((ref): ref is EntityRef => ref !== null);
  const batches: EntityRef[][] = [];
  for (let at = 0; at < refs.length; at += BATCH)
    batches.push(refs.slice(at, at + BATCH));
  const found = (
    await Promise.all(batches.map((batch) => resolveRefs(batch)))
  ).flat();
  const items: FoundItem[] = found.map((entity) => ({
    id: entity.id,
    kind: entity.kind,
    name: localize(entity.name, locale),
    href: entityHref(entity),
    art: artSource(entity),
  }));
  return Response.json(items, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
