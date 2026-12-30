import "server-only";
import type { Locale } from "@/i18n/locales";
import { neighborEntityId, type DressCharacter, type DressPerson } from "@/lib/dress-characters";
import { localize } from "@/lib/localize";
import type { Neighbor } from "@/types/game-data";

export const DRESS_CHARACTERS: readonly DressCharacter[] = [
  { id: 3, slug: "glenn", size: "small" },
  { id: 5, slug: "elsasani", size: "medium" },
  { id: 7, slug: "mors", size: "medium" },
  { id: 11, slug: "manna", size: "medium" },
  { id: 12, slug: "medowlyn", size: "medium" },
  { id: 14, slug: "nalo", size: "medium" },
  { id: 16, slug: "trixie", size: "medium" },
  { id: 1005, slug: "frostia", size: "medium" },
  { id: 1007, slug: "mobai", size: "big" },
  { id: 1008, slug: "rebella", size: "medium" },
  { id: 1009, slug: "isaki", size: "small" },
  { id: 1010, slug: "yunguo", size: "medium" },
  { id: 1011, slug: "dorjelang", size: "big" },
  { id: 1013, slug: "msafiri", size: "medium" },
  { id: 1015, slug: "nerina", size: "medium" },
  { id: 1017, slug: "harpeno", size: "medium" },
  { id: 1018, slug: "tika", size: "small" },
  { id: 1019, slug: "heyu", size: "medium" },
];

export function dressCharacterByEntityId(entityId: string | null | undefined): DressCharacter | null {
  return DRESS_CHARACTERS.find((character) => neighborEntityId(character) === entityId) ?? null;
}

export function publicDressCharacters(publicNeighbors: readonly Pick<Neighbor, "id">[]): DressCharacter[] {
  const ids = new Set(publicNeighbors.map((neighbor) => neighbor.id));
  return DRESS_CHARACTERS.filter((character) => ids.has(neighborEntityId(character)));
}

export function publicDressPeople(
  publicNeighbors: readonly Pick<Neighbor, "id" | "name" | "icon">[],
  locale: Locale,
): DressPerson[] {
  const byId = new Map(publicNeighbors.map((neighbor) => [neighbor.id, neighbor]));
  return DRESS_CHARACTERS.flatMap((character) => {
    const neighbor = byId.get(neighborEntityId(character));
    if (!neighbor) return [];
    return [{ ...character, name: localize(neighbor.name, locale) || character.slug, icon: neighbor.icon ?? null }];
  });
}
