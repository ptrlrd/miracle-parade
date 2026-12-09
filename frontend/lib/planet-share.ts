import { isServer, type GameServer } from "./daily-reset";
import { textError, tidyText, type FriendCardError } from "./friend-card";

export const PLANETS_PATH = "/tools/planet-gallery";
export const PLANET_FILE_MAX = 8 * 1024 * 1024;
export const PLANET_FILE_TYPES = ["image/png", "image/jpeg", "image/webp"];
export const PLANET_TITLE_MAX = 60;
export const PLANET_NOTE_MAX = 200;

export interface PlanetDraft {
  title: string;
  note: string;
  server: string;
}

export interface PlanetFile {
  type: string;
  size: number;
}

export interface PlanetFields {
  title: string;
  note: string;
  server: GameServer;
}

export type PlanetError =
  | FriendCardError
  | "file"
  | "fileType"
  | "fileSize"
  | "title"
  | "titleLong"
  | "planetNoteLong";
export type PlanetField = keyof PlanetDraft | "file";
export type PlanetCheck =
  | { ok: true; share: PlanetFields }
  | { ok: false; field: PlanetField; error: PlanetError };

export function checkPlanetShare(draft: PlanetDraft, file: PlanetFile | null): PlanetCheck {
  if (!file || file.size <= 0) return { ok: false, field: "file", error: "file" };
  if (!PLANET_FILE_TYPES.includes(file.type)) return { ok: false, field: "file", error: "fileType" };
  if (file.size > PLANET_FILE_MAX) return { ok: false, field: "file", error: "fileSize" };
  const title = tidyText(draft.title);
  if (!title) return { ok: false, field: "title", error: "title" };
  const titleError = textError(title, PLANET_TITLE_MAX, "nameLong");
  if (titleError) {
    return { ok: false, field: "title", error: titleError === "nameLong" ? "titleLong" : titleError };
  }
  if (!isServer(draft.server)) return { ok: false, field: "server", error: "server" };
  const note = tidyText(draft.note);
  const noteError = textError(note, PLANET_NOTE_MAX, "noteLong");
  if (noteError) {
    return { ok: false, field: "note", error: noteError === "noteLong" ? "planetNoteLong" : noteError };
  }
  return { ok: true, share: { title, note, server: draft.server } };
}

export function planetHref(id: string): string {
  return `${PLANETS_PATH}/${id}`;
}

export function planetFileUrl(id: string, variant: "thumb" | "preview" | "original"): string {
  return `/api/editor/planets/${encodeURIComponent(id)}/${variant}`;
}

export function fileSizeLabel(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
