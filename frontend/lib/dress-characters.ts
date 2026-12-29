import type { Locale } from "@/i18n/locales";
import { localize } from "@/lib/localize";
import { MODELS_URL } from "@/lib/site";
import type { CharacterManifest, PoseStep } from "@/lib/character";
import type { Neighbor } from "@/types/game-data";

export type DressSize = "small" | "medium" | "big";

export interface DressCharacter {
  id: number;
  slug: string;
  size: DressSize;
}

export interface DressPerson extends DressCharacter {
  name: string;
  icon: string | null;
}

export const DRESS_PARAM = "who";
export const DRESSUP_URL = `${MODELS_URL}/dressup`;
export const DRESS_BODY_FOLDER = "b2";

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

export function dressCharacterBySlug(slug: string | null | undefined): DressCharacter | null {
  return DRESS_CHARACTERS.find((character) => character.slug === slug) ?? null;
}

export function neighborEntityId(character: DressCharacter): string {
  return `neighbor.${character.id}`;
}

export function dressCharacterByEntityId(entityId: string | null | undefined): DressCharacter | null {
  return DRESS_CHARACTERS.find((character) => neighborEntityId(character) === entityId) ?? null;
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

const STANCES: Readonly<Record<string, readonly PoseStep[]>> = {
  manna: [
    { bone: "Tail_B_A01", rotation: [-0.0091, -0.0867, -0.1041, 0.9907] },
    { bone: "Tail_B_A02", rotation: [-0.0149, -0.121, -0.121, 0.9851] },
    { bone: "Tail_B_A03", rotation: [-0.0106, -0.1214, -0.0865, 0.9888] },
    { bone: "Tail_B_A04", rotation: [-0.0043, -0.1218, -0.0346, 0.9919] },
    { bone: "Tail_B_A05", rotation: [0.0024, -0.0697, 0.0348, 0.997] },
    { bone: "Tail_B_A06", rotation: [0.0, 0.0, 0.1219, 0.9925] },
  ],
};

export function withStance(manifest: CharacterManifest, character: DressCharacter): CharacterManifest {
  const stance = STANCES[character.slug];
  return stance ? { ...manifest, body: { ...manifest.body, stance: [...stance] } } : manifest;
}

export function withCurrentBody(manifest: CharacterManifest): CharacterManifest {
  const file = manifest.body.file.replace(/^b\//, `${DRESS_BODY_FOLDER}/`);
  return { ...manifest, body: { ...manifest.body, file } };
}

export function dressManifestUrl(character: DressCharacter): string {
  return `${DRESSUP_URL}/mp/${character.id}.json`;
}

export type Who =
  | { kind: "player" }
  | { kind: "character"; character: DressCharacter }
  | { kind: "unknown" };

export function readWho(search: string, offered: readonly DressCharacter[]): Who {
  const value = new URLSearchParams(search).get(DRESS_PARAM);
  if (value === null) return { kind: "player" };
  const character = offered.find((each) => each.slug === value);
  return character ? { kind: "character", character } : { kind: "unknown" };
}

export function withWho(slug: string | null, search: string): string {
  if (!slug) return search;
  const rest = [...new URLSearchParams(search)].filter(([key]) => key !== DRESS_PARAM);
  return `?${new URLSearchParams([[DRESS_PARAM, slug], ...rest]).toString()}`;
}

export function dressStudioHref(path: string, slug: string): string {
  return `${path}${withWho(slug, "")}`;
}
