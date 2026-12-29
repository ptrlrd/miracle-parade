import type { Wardrobe, WardrobeEntry } from "@/app/components/character/PiecePicker";
import { DEFAULT_LOCALE, type Locale } from "@/i18n/locales";
import { listEntities } from "@/lib/api";
import { getDataTable } from "@/lib/data-tables";
import { clothingNumber } from "@/lib/character";
import { localize } from "@/lib/localize";
import { pieceOffers, type PieceOffers } from "@/lib/piece-offers";
import { SHOP_TABLE } from "@/lib/shop-listing";
import type { Clothing, Localized } from "@/types/game-data";

interface NamedEntry {
  name: string;
  eng?: string;
}

export interface SetEntry extends NamedEntry {
  pieces: number[];
}

export type SetNames = Readonly<Record<string, SetEntry>>;

export interface StudioCatalog {
  wardrobe: Wardrobe;
  sets: SetNames;
  offers: PieceOffers;
  counts: { pieces: number; sets: number };
}

function named(text: Localized | undefined, locale: Locale): NamedEntry {
  const name = localize(text, locale);
  const eng = localize(text, DEFAULT_LOCALE);
  return eng && eng !== name ? { name, eng } : { name };
}

function wardrobeOf(clothing: readonly Clothing[], locale: Locale): Wardrobe {
  const wardrobe: Record<string, WardrobeEntry> = {};
  for (const entity of clothing) {
    const id = clothingNumber(entity.id);
    if (!id) continue;
    const { name, eng } = named(entity.name, locale);
    wardrobe[id] = {
      name,
      slug: entity.slug,
      ...(eng ? { eng } : {}),
      ...(entity.icon ? { icon: entity.icon } : {}),
    };
  }
  return wardrobe;
}

export async function getStudioCatalog(locale: Locale): Promise<StudioCatalog> {
  const [clothing, sets, shops] = await Promise.all([
    listEntities("clothing"),
    listEntities("outfit-set"),
    getDataTable(SHOP_TABLE).catch(() => null),
  ]);
  const wardrobe = wardrobeOf(clothing, locale);
  const names: Record<string, SetEntry> = {};
  for (const set of sets) {
    names[set.slug] = {
      ...named(set.name, locale),
      pieces: set.pieces.flatMap((piece) => clothingNumber(piece.id) ?? []),
    };
  }
  return {
    wardrobe,
    sets: names,
    offers: pieceOffers(clothing, shops, locale),
    counts: { pieces: Object.keys(wardrobe).length, sets: sets.length },
  };
}
