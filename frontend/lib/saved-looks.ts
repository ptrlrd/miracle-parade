import { isPoseId, readLook, type Look } from "./character";

export const SAVED_LOOKS_KEY = "mp-studio-looks";
export const SAVED_LOOKS_VERSION = 1;
export const MAX_SAVED_LOOKS = 60;
export const MAX_LOOK_NAME = 60;

export interface SavedLook {
  id: string;
  name: string;
  look: Look;
  pose?: string;
  savedAt: number;
}

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function cleanName(name: string): string {
  return name.replace(/\s+/g, " ").trim().slice(0, MAX_LOOK_NAME).trim();
}

function readEntry(raw: unknown): SavedLook | null {
  if (!isObject(raw)) return null;
  if (typeof raw.id !== "string" || !/^[\w-]{1,40}$/.test(raw.id)) return null;
  if (typeof raw.name !== "string") return null;
  const name = cleanName(raw.name);
  const look = readLook(raw.look) ?? (isObject(raw.look) && isObject(raw.look.pieces) ? { pieces: {} } : null);
  const savedAt = typeof raw.savedAt === "number" && Number.isFinite(raw.savedAt) ? raw.savedAt : null;
  if (!name || !look || savedAt === null) return null;
  return { id: raw.id, name, look, ...(isPoseId(raw.pose) ? { pose: raw.pose } : {}), savedAt };
}

export function parseSavedLooks(raw: string | null): SavedLook[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!isObject(data) || data.v !== SAVED_LOOKS_VERSION || !Array.isArray(data.looks)) return [];
  const seen = new Set<string>();
  const looks: SavedLook[] = [];
  for (const entry of data.looks) {
    const look = readEntry(entry);
    if (!look || seen.has(look.id)) continue;
    seen.add(look.id);
    looks.push(look);
  }
  return looks.sort((a, b) => b.savedAt - a.savedAt).slice(0, MAX_SAVED_LOOKS);
}

export function serializeSavedLooks(looks: readonly SavedLook[]): string {
  return JSON.stringify({ v: SAVED_LOOKS_VERSION, looks: looks.slice(0, MAX_SAVED_LOOKS) });
}

export function addSavedLook(
  looks: readonly SavedLook[],
  entry: { id: string; name: string; look: Look; pose?: string | null; savedAt: number },
): SavedLook[] {
  const name = cleanName(entry.name);
  const look = readLook(entry.look) ?? { pieces: {} };
  const saved: SavedLook = {
    id: entry.id,
    name: name || "-",
    look,
    ...(isPoseId(entry.pose) ? { pose: entry.pose } : {}),
    savedAt: entry.savedAt,
  };
  return [saved, ...looks.filter((other) => other.id !== entry.id)].slice(0, MAX_SAVED_LOOKS);
}

export function renameSavedLook(looks: readonly SavedLook[], id: string, name: string): SavedLook[] {
  const clean = cleanName(name);
  if (!clean) return [...looks];
  return looks.map((entry) => (entry.id === id ? { ...entry, name: clean } : entry));
}

export function removeSavedLook(looks: readonly SavedLook[], id: string): SavedLook[] {
  return looks.filter((entry) => entry.id !== id);
}

export function newLookId(now: number, random: number): string {
  return `${now.toString(36)}-${Math.floor(random * 36 ** 6).toString(36)}`;
}

export const CHARACTER_LOOKS_PREFIX = "mp-studio-looks-n-";

export function savedLooksKeyFor(slug: string | null): string {
  return slug ? `${CHARACTER_LOOKS_PREFIX}${slug}` : SAVED_LOOKS_KEY;
}
