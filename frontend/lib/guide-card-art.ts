import { cache } from "react";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/locales";
import type { Guide } from "@/lib/api";
import { listEntities } from "@/lib/api";
import { SEGMENT_KINDS, type RouteSegment } from "@/lib/entity-links";
import { firstGuidePicture, guideArtLinks, readingMinutes, type GuidePicture } from "@/lib/guide-art";
import { localize } from "@/lib/localize";
import type { EntityKind } from "@/types/game-data";

export interface GuideCardArt {
  picture: GuidePicture | null;
  icons: string[];
  minutes: number;
}

const ICONS_WANTED = 3;

const iconsOfKind = cache(async (kind: EntityKind): Promise<Map<string, string>> => {
  try {
    const rows = await listEntities(kind);
    return new Map(rows.flatMap((row) => (row.icon ? [[row.slug, row.icon] as const] : [])));
  } catch {
    return new Map();
  }
});

async function iconFor(segment: string, slug: string): Promise<string | null> {
  const kinds = SEGMENT_KINDS[segment as RouteSegment] ?? [];
  for (const kind of kinds) {
    const icon = (await iconsOfKind(kind)).get(slug);
    if (icon) return icon;
  }
  return null;
}

export async function guideCardArt(guide: Guide, locale: Locale): Promise<GuideCardArt> {
  const body = localize(guide.notes, locale) || localize(guide.notes, DEFAULT_LOCALE);
  const picture = firstGuidePicture(body);
  const icons: string[] = [];
  if (!picture) {
    for (const link of guideArtLinks(body)) {
      const icon = await iconFor(link.segment, link.slug);
      if (icon && !icons.includes(icon)) icons.push(icon);
      if (icons.length === ICONS_WANTED) break;
    }
  }
  return { picture, icons, minutes: readingMinutes(body) };
}
