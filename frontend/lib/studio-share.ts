import { clothingNumber, decodeStudioParams, LOOK_PARAM, packLook, unpackLook } from "@/lib/character";
import { DRESS_PARAM, findDressCharacter, type DressCharacter } from "@/lib/dress-characters";
import type { EntityRef } from "@/types/game-data";

export const STUDIO_CARDS_PATH = "/api/editor/studio-cards";
export const MAX_CARD_BYTES = 1_500_000;
const BODY_CATEGORIES = new Set(["hair", "face"]);

type SearchValues = Record<string, string | string[] | undefined>;

export interface ClothingFacts {
  id: string;
  category: string;
}

export interface SetFacts<Name> {
  name: Name;
  pieces: EntityRef[];
}

export function searchFrom(values: SearchValues): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (first !== undefined) params.set(key, first);
  }
  return params.toString();
}

const CHARACTER_CODE = /^n([0-9]{1,6})\.(.+)$/;

export function cardCodeFor(
  look: string,
  who: string | null | undefined,
  offered: readonly DressCharacter[],
): string {
  const character = findDressCharacter(who, offered);
  return character ? `n${character.id}.${look}` : look;
}

export function splitCardCode(
  code: string,
  offered: readonly DressCharacter[],
): { look: string; characterId: number | null } {
  const found = CHARACTER_CODE.exec(code);
  const id = found ? Number(found[1]) : null;
  return found && offered.some((character) => character.id === id)
    ? { look: found[2], characterId: id }
    : { look: code, characterId: null };
}

export function cardCodeFromSearch(search: string, offered: readonly DressCharacter[]): string | null {
  const params = new URLSearchParams(search);
  const who = params.get(DRESS_PARAM);
  if (params.has(LOOK_PARAM)) {
    const code = params.get(LOOK_PARAM);
    return code && unpackLook(code) ? cardCodeFor(code, who, offered) : null;
  }
  const look = decodeStudioParams(search);
  if (!look.present) return null;
  const packed = packLook(look);
  return packed ? cardCodeFor(packed, who, offered) : null;
}

export function cardCodeFromUrl(url: string, offered: readonly DressCharacter[]): string | null {
  try {
    const params = new URL(url).searchParams;
    const code = params.get(LOOK_PARAM);
    return code && unpackLook(code) ? cardCodeFor(code, params.get(DRESS_PARAM), offered) : null;
  } catch {
    return null;
  }
}

export function lookClothing(code: string, clothing: readonly ClothingFacts[]): number[] {
  const ids = new Set(unpackLook(code)?.ids ?? []);
  const worn: number[] = [];
  for (const piece of clothing) {
    const id = clothingNumber(piece.id);
    if (id !== null && ids.has(id) && !BODY_CATEGORIES.has(piece.category)) worn.push(id);
  }
  return worn.sort((a, b) => a - b);
}

export function matchingSetName<Name>(
  worn: readonly number[],
  clothing: readonly ClothingFacts[],
  sets: readonly SetFacts<Name>[],
): Name | null {
  if (worn.length === 0) return null;
  const body = new Set(
    clothing.filter((piece) => BODY_CATEGORIES.has(piece.category)).map((piece) => piece.id),
  );
  for (const set of sets) {
    const pieces = set.pieces
      .filter((ref) => !body.has(ref.id))
      .map((ref) => clothingNumber(ref.id))
      .filter((id): id is number => id !== null);
    const unique = new Set(pieces);
    if (unique.size === worn.length && worn.every((id) => unique.has(id))) return set.name;
  }
  return null;
}

const sent = new Set<string>();
let unavailable = false;

async function fitCard(blob: Blob): Promise<Blob | null> {
  if (blob.size <= MAX_CARD_BYTES) return blob;
  if (typeof createImageBitmap !== "function") return null;
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0);
  bitmap.close();
  const smaller = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/webp", 0.9));
  return smaller && smaller.type === "image/webp" && smaller.size <= MAX_CARD_BYTES ? smaller : null;
}

export async function offerShareCard(
  url: string,
  card: Blob,
  offered: readonly DressCharacter[],
): Promise<void> {
  const code = cardCodeFromUrl(url, offered);
  if (!code || unavailable || sent.has(code)) return;
  sent.add(code);
  try {
    const body = await fitCard(card);
    if (!body) return;
    const response = await fetch(`${STUDIO_CARDS_PATH}/${encodeURIComponent(code)}`, {
      method: "POST",
      headers: { "content-type": body.type || "image/png", accept: "application/json" },
      body,
      credentials: "omit",
      cache: "no-store",
    });
    if ([404, 405, 429, 503].includes(response.status)) unavailable = true;
  } catch {
    unavailable = true;
  }
}
