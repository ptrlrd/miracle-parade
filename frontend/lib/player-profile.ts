import { isServer, type GameServer } from "@/lib/daily-reset";
import { cleanStarCode, tidyText } from "@/lib/friend-card";

export const PLAYER_NAME_MAX = 24;
const UID = /^\d{6,12}$/;

export interface PlayerProfile {
  name: string;
  uid: string;
  server: GameServer | "";
  starCode: string;
}

export const EMPTY_PLAYER: PlayerProfile = { name: "", uid: "", server: "", starCode: "" };

export type PlayerField = "uid" | "starCode";
export type PlayerCheck = { ok: true; player: PlayerProfile } | { ok: false; field: PlayerField };

const text = (value: unknown): string => (typeof value === "string" ? value : "");

export function readPlayerProfile(value: unknown): PlayerProfile {
  if (!value || typeof value !== "object") return EMPTY_PLAYER;
  const saved = value as Record<string, unknown>;
  const uid = text(saved.uid).trim();
  const server = saved.server;
  return {
    name: tidyText(text(saved.name)).slice(0, PLAYER_NAME_MAX),
    uid: UID.test(uid) ? uid : "",
    server: isServer(server) ? server : "",
    starCode: cleanStarCode(text(saved.starCode)) ?? "",
  };
}

export function checkPlayerDraft(draft: Record<keyof PlayerProfile, string>): PlayerCheck {
  const uid = draft.uid.trim();
  if (uid && !UID.test(uid)) return { ok: false, field: "uid" };
  const starCode = draft.starCode.trim() ? cleanStarCode(draft.starCode) : "";
  if (starCode === null) return { ok: false, field: "starCode" };
  return {
    ok: true,
    player: {
      name: tidyText(draft.name).slice(0, PLAYER_NAME_MAX),
      uid,
      server: isServer(draft.server) ? draft.server : "",
      starCode,
    },
  };
}

export function playerIsEmpty(player: PlayerProfile): boolean {
  return !player.name && !player.uid && !player.server && !player.starCode;
}

export function samePlayer(a: PlayerProfile, b: PlayerProfile): boolean {
  return a.name === b.name && a.uid === b.uid && a.server === b.server && a.starCode === b.starCode;
}

export function mergePlayer(mine: PlayerProfile, theirs: PlayerProfile): PlayerProfile {
  return {
    name: mine.name || theirs.name,
    uid: mine.uid || theirs.uid,
    server: mine.server || theirs.server,
    starCode: mine.starCode || theirs.starCode,
  };
}
