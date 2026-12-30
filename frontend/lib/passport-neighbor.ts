import { isPoseId, readLook, type Look } from "@/lib/character";
import { findDressCharacter, neighborEntityId, type DressCharacter } from "@/lib/dress-characters";
import { LIMITS, readView, within, type PhotoView } from "@/lib/photo-view";

export const NEIGHBOR_PORTRAIT_KEY = "mp-passport-neighbor";
export const NEIGHBOR_PORTRAIT_VERSION = 1;

export interface NeighborPortrait {
  who: string;
  look: Look;
  pose: string | null;
  view: PhotoView | null;
  at: number | null;
}

export interface StoredPortrait extends NeighborPortrait {
  on: boolean;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function readNeighborLook(raw: unknown): Look | null {
  const look = readLook(raw);
  if (look) return look;
  return isObject(raw) && isObject(raw.pieces) && Object.keys(raw.pieces).length === 0 ? { pieces: {} } : null;
}

export function readNeighborPortrait(raw: unknown, offered: readonly DressCharacter[]): NeighborPortrait | null {
  if (!isObject(raw) || typeof raw.who !== "string" || !findDressCharacter(raw.who, offered)) return null;
  const look = readNeighborLook(raw.look);
  if (!look) return null;
  return {
    who: raw.who,
    look,
    pose: isPoseId(raw.pose) ? raw.pose : null,
    view: readView(raw.view),
    at: within(raw.at, LIMITS.at) ? raw.at : null,
  };
}

export function parseStoredPortrait(raw: string | null, offered: readonly DressCharacter[]): StoredPortrait | null {
  if (!raw) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObject(data) || data.v !== NEIGHBOR_PORTRAIT_VERSION) return null;
  const portrait = readNeighborPortrait(data, offered);
  return portrait ? { ...portrait, on: data.on !== false } : null;
}

export function serializeStoredPortrait(portrait: StoredPortrait): string {
  return JSON.stringify({
    v: NEIGHBOR_PORTRAIT_VERSION,
    who: portrait.who,
    look: portrait.look,
    pose: portrait.pose,
    view: portrait.view,
    at: portrait.at,
    on: portrait.on,
  });
}

export function portraitRef(who: string, offered: readonly DressCharacter[]): string | null {
  const character = findDressCharacter(who, offered);
  return character ? neighborEntityId(character) : null;
}

export function portraitKey(stored: StoredPortrait | null, ownLook: Look | null): string {
  if (stored !== null && stored.on) {
    return `n|${stored.who}|${stored.pose ?? ""}|${stored.at ?? ""}|${stored.view ? JSON.stringify(stored.view) : ""}|${JSON.stringify(stored.look)}`;
  }
  return ownLook ? JSON.stringify(ownLook) : "";
}
