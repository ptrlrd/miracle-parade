import { SERVERS, isServer, type GameServer } from "./daily-reset";
import {
  LANGUAGES_MAX,
  LOOKING_FOR,
  LOOKING_MAX,
  PROFILE_LANGUAGES,
  isPlayTime,
  type PlayTime,
} from "./profile-details";

export const FRIEND_GALAXIES = ["hexia", "taffeh"] as const;
export type FriendGalaxy = (typeof FRIEND_GALAXIES)[number];
export const FRIEND_SERVERS = SERVERS;

export const STAR_CODE_PREFIXES: Record<GameServer, string> = {
  america: "USA",
  europe: "EUR",
  asia: "ASIA",
  tw: "THM",
};
export const STAR_CODE_TAIL_MIN = 6;
export const STAR_CODE_TAIL_MAX = 10;
export const STAR_CODE_EXAMPLE = "USA-1234567908";
export const FRIEND_NAME_MAX = 20;
export const FRIEND_NOTE_MAX = 120;
export const FRIEND_CARD_DAYS = 14;

export interface FriendCardDraft {
  starCode: string;
  name: string;
  server: string;
  galaxy: string;
  note: string;
  languages: string[];
  lookingFor: string[];
  playTime: string;
  adult: boolean;
}

export interface FriendCardFields {
  starCode: string;
  name: string;
  server: GameServer;
  galaxy: FriendGalaxy;
  note: string;
  languages: string[];
  lookingFor: string[];
  playTime: PlayTime | "";
  adult: boolean;
}

export type FriendCardError =
  | "code"
  | "codeServer"
  | "server"
  | "galaxy"
  | "nameLong"
  | "noteLong"
  | "languages"
  | "lookingFor"
  | "playTime"
  | "characters"
  | "mention"
  | "link";

export type FriendCardCheck =
  | { ok: true; card: FriendCardFields }
  | { ok: false; field: keyof FriendCardDraft; error: FriendCardError };

const STAR_CODE = new RegExp(
  `^(${Object.values(STAR_CODE_PREFIXES).join("|")})-[A-Z0-9]{${STAR_CODE_TAIL_MIN},${STAR_CODE_TAIL_MAX}}$`,
);
const TYPED_PREFIX = new RegExp(`^(${Object.values(STAR_CODE_PREFIXES).join("|")})-(.*)$`);
const UNKNOWN_DASH = /^[A-Z]{3}-/;
const BARE_PREFIX = /^(USA|EUR|ASIA|THM)([A-Z0-9][A-Z0-9\s-]*)$/;
const TLDS =
  "com|net|org|gg|io|me|co|xyz|ru|cn|jp|kr|de|fr|uk|tv|ly|app|dev|info|link|site|top|club|" +
  "shop|online|biz|cc|to|us|eu|tw|hk|id|vn|th|br|es|it|tr|in|live|fun|vip|page|store";
const LINK = new RegExp(
  `https?:|://|www\\.|discord\\.gg|discord\\.com|[a-z0-9]\\.(?:${TLDS})(?![a-z0-9])`,
);
const HIDDEN = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Co}\p{Cs}\p{Cn}]/u;
const STACKED_MARKS =
  /[\u0300-\u036f\u0483-\u0489\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]{2,}/u;
const DOT_LOOKALIKES = /[\u3002\uff61\u2024\u00b7\u2027]/gu;

export function isFriendGalaxy(value: unknown): value is FriendGalaxy {
  return (FRIEND_GALAXIES as readonly unknown[]).includes(value);
}

export function starCodeServer(code: string): GameServer | null {
  const prefix = code.trim().toUpperCase().split("-")[0];
  const found = (Object.keys(STAR_CODE_PREFIXES) as GameServer[]).find(
    (server) => STAR_CODE_PREFIXES[server] === prefix,
  );
  return found ?? null;
}

const LEGACY_STAR_CODE = /^[A-Z0-9][A-Z0-9-]{2,22}[A-Z0-9]$/;

export function readStarCode(value: string): string {
  const code = value.trim().toUpperCase();
  return STAR_CODE.test(code) || LEGACY_STAR_CODE.test(code) ? code : "";
}

export function starCodeTail(code: string): string {
  return STAR_CODE.test(code) ? code.slice(code.indexOf("-") + 1) : "";
}

export function cleanStarCode(
  value: string,
  server?: string | null,
  stored?: string | null,
): string | null {
  const code = value.trim().toUpperCase();
  if (stored && code === stored.trim().toUpperCase()) return code;
  if (!STAR_CODE.test(code)) return null;
  if (isServer(server) && starCodeServer(code) !== server) return null;
  return code;
}

export function starCodeError(
  value: string,
  server?: string | null,
  stored?: string | null,
): "code" | "codeServer" | null {
  const code = value.trim().toUpperCase();
  if (cleanStarCode(code, server, stored)) return null;
  return STAR_CODE.test(code) ? "codeServer" : "code";
}

export function retargetStarCode(code: string, server: string): string {
  if (!isServer(server) || !STAR_CODE.test(code)) return code;
  return `${STAR_CODE_PREFIXES[server]}-${starCodeTail(code)}`;
}

export function splitStarCode(code: string): { prefix: string; tail: string } | null {
  const found = TYPED_PREFIX.exec(code);
  return found ? { prefix: found[1], tail: found[2] } : null;
}

export function typeStarCode(
  text: string,
  server: string,
  full = false,
  dashed = false,
): { code: string; server: GameServer | null } {
  const typed = text.trim().toUpperCase().replace(/[\s_]+/g, "");
  const dash = TYPED_PREFIX.exec(typed);
  if (dash) {
    const tail = dash[2].replace(/[^A-Z0-9]/g, "").slice(0, STAR_CODE_TAIL_MAX);
    return { code: tail ? `${dash[1]}-${tail}` : "", server: starCodeServer(dash[1]) };
  }
  if (UNKNOWN_DASH.test(typed)) return { code: typed.slice(0, STAR_CODE_TAIL_MAX + 5), server: null };
  const bare = dashed ? null : BARE_PREFIX.exec(typed);
  const rest = bare ? bare[2].replace(/[^A-Z0-9]/g, "") : "";
  if (bare && rest.length >= STAR_CODE_TAIL_MIN) {
    return { code: `${bare[1]}-${rest.slice(0, STAR_CODE_TAIL_MAX)}`, server: starCodeServer(bare[1]) };
  }
  if (isServer(server) && !full) {
    const tail = typed.replace(/[^A-Z0-9]/g, "").slice(0, STAR_CODE_TAIL_MAX);
    return { code: tail ? `${STAR_CODE_PREFIXES[server]}-${tail}` : "", server: null };
  }
  return { code: typed.slice(0, STAR_CODE_TAIL_MAX + 5), server: null };
}

export interface StarCodeEdit {
  code: string;
  server: GameServer | null;
  dashed: boolean;
}

export function editStarCode(
  memory: { code: string; dashed: boolean },
  value: string,
  text: string,
  server: string,
): StarCodeEdit {
  const split = splitStarCode(value);
  const shown = isServer(server) && (value === "" || split) ? (split?.tail ?? "") : value;
  const legacy = value !== "" && split === null;
  const pasted = text.length - shown.length > 1;
  const dashed = memory.dashed && memory.code === value && !pasted;
  const next = typeStarCode(text, server, legacy, dashed);
  return {
    code: next.code,
    server: next.server,
    dashed: dashed || splitStarCode(text.trim().toUpperCase()) !== null,
  };
}

export function tidyText(value: string): string {
  return value.normalize("NFKC").split(/\s+/u).filter(Boolean).join(" ");
}

export function textLength(value: string): number {
  return Array.from(value).length;
}

export function looksLikeLink(value: string): boolean {
  return LINK.test(value.toLowerCase().replace(DOT_LOOKALIKES, "."));
}

export function textError(text: string, limit: number, tooLong: FriendCardError): FriendCardError | null {
  if (HIDDEN.test(text) || STACKED_MARKS.test(text)) return "characters";
  if (textLength(text) > limit) return tooLong;
  if (text.includes("@")) return "mention";
  if (looksLikeLink(text)) return "link";
  return null;
}

export function checkFriendCard(draft: FriendCardDraft, stored?: string | null): FriendCardCheck {
  const codeError = starCodeError(draft.starCode, draft.server, stored);
  if (codeError) return { ok: false, field: "starCode", error: codeError };
  const starCode = draft.starCode.trim().toUpperCase();
  const name = tidyText(draft.name);
  const nameError = textError(name, FRIEND_NAME_MAX, "nameLong");
  if (nameError) return { ok: false, field: "name", error: nameError };
  if (!isServer(draft.server)) return { ok: false, field: "server", error: "server" };
  if (!isFriendGalaxy(draft.galaxy)) return { ok: false, field: "galaxy", error: "galaxy" };
  const note = tidyText(draft.note);
  const noteError = textError(note, FRIEND_NOTE_MAX, "noteLong");
  if (noteError) return { ok: false, field: "note", error: noteError };
  const languages = [...new Set(draft.languages)];
  if (languages.length > LANGUAGES_MAX || languages.some((each) => !(PROFILE_LANGUAGES as readonly string[]).includes(each))) {
    return { ok: false, field: "languages", error: "languages" };
  }
  const lookingFor = [...new Set(draft.lookingFor)];
  if (lookingFor.length > LOOKING_MAX || lookingFor.some((each) => !(LOOKING_FOR as readonly string[]).includes(each))) {
    return { ok: false, field: "lookingFor", error: "lookingFor" };
  }
  if (draft.playTime && !isPlayTime(draft.playTime)) return { ok: false, field: "playTime", error: "playTime" };
  const playTime = isPlayTime(draft.playTime) ? draft.playTime : "";
  return {
    ok: true,
    card: {
      starCode,
      name,
      server: draft.server,
      galaxy: draft.galaxy,
      note,
      languages,
      lookingFor,
      playTime,
      adult: draft.adult,
    },
  };
}
