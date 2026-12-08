import { SERVERS, isServer, type GameServer } from "./daily-reset";

export const FRIEND_GALAXIES = ["hexia", "taffeh"] as const;
export type FriendGalaxy = (typeof FRIEND_GALAXIES)[number];
export const FRIEND_SERVERS = SERVERS;

export const STAR_CODE_MIN = 4;
export const STAR_CODE_MAX = 24;
export const FRIEND_NAME_MAX = 20;
export const FRIEND_NOTE_MAX = 120;
export const FRIEND_CARD_DAYS = 14;

export interface FriendCardDraft {
  starCode: string;
  name: string;
  server: string;
  galaxy: string;
  note: string;
}

export interface FriendCardFields {
  starCode: string;
  name: string;
  server: GameServer;
  galaxy: FriendGalaxy;
  note: string;
}

export type FriendCardError =
  | "code"
  | "server"
  | "galaxy"
  | "nameLong"
  | "noteLong"
  | "characters"
  | "mention"
  | "link";

export type FriendCardCheck =
  | { ok: true; card: FriendCardFields }
  | { ok: false; field: keyof FriendCardDraft; error: FriendCardError };

const STAR_CODE = /^[A-Z0-9][A-Z0-9-]{2,22}[A-Z0-9]$/;
const TLDS =
  "com|net|org|gg|io|me|co|xyz|ru|cn|jp|kr|de|fr|uk|tv|ly|app|dev|info|link|site|top|club|" +
  "shop|online|biz|cc|to|us|eu|tw|hk|id|vn|th|br|es|it|tr|in|live|fun|vip|page|store";
const LINK = new RegExp(
  `https?:|://|www\\.|discord\\.gg|discord\\.com|[a-z0-9]\\.(?:${TLDS})(?![a-z0-9])`,
);
const HIDDEN = /[\p{Cc}\p{Zl}\p{Zp}\p{Co}\p{Cs}\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/u;

export function isFriendGalaxy(value: unknown): value is FriendGalaxy {
  return (FRIEND_GALAXIES as readonly unknown[]).includes(value);
}

export function cleanStarCode(value: string): string | null {
  const code = value.trim().toUpperCase();
  return STAR_CODE.test(code) ? code : null;
}

export function tidyText(value: string): string {
  return value.normalize("NFKC").split(/\s+/u).filter(Boolean).join(" ");
}

export function textLength(value: string): number {
  return Array.from(value).length;
}

export function looksLikeLink(value: string): boolean {
  return LINK.test(value.toLowerCase());
}

function textError(text: string, limit: number, tooLong: FriendCardError): FriendCardError | null {
  if (HIDDEN.test(text)) return "characters";
  if (textLength(text) > limit) return tooLong;
  if (text.includes("@")) return "mention";
  if (looksLikeLink(text)) return "link";
  return null;
}

export function checkFriendCard(draft: FriendCardDraft): FriendCardCheck {
  const starCode = cleanStarCode(draft.starCode);
  if (!starCode) return { ok: false, field: "starCode", error: "code" };
  const name = tidyText(draft.name);
  const nameError = textError(name, FRIEND_NAME_MAX, "nameLong");
  if (nameError) return { ok: false, field: "name", error: nameError };
  if (!isServer(draft.server)) return { ok: false, field: "server", error: "server" };
  if (!isFriendGalaxy(draft.galaxy)) return { ok: false, field: "galaxy", error: "galaxy" };
  const note = tidyText(draft.note);
  const noteError = textError(note, FRIEND_NOTE_MAX, "noteLong");
  if (noteError) return { ok: false, field: "note", error: noteError };
  return { ok: true, card: { starCode, name, server: draft.server, galaxy: draft.galaxy, note } };
}
