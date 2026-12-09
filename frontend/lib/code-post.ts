import { isServer, type GameServer } from "./daily-reset";
import { FRIEND_NOTE_MAX, cleanStarCode, textError, tidyText, type FriendCardError } from "./friend-card";

export const POST_KINDS = ["blueprint", "event", "team"] as const;
export type PostKind = (typeof POST_KINDS)[number];
export const POST_TITLE_MAX = 60;
export const POST_LINK_MAX = 200;
export const EVENT_AHEAD_DAYS = 90;

export interface PostDraft {
  title: string;
  code: string;
  invite: string;
  server: string;
  starCode: string;
  note: string;
  endsOn: string;
}

export const EMPTY_POST: PostDraft = {
  title: "",
  code: "",
  invite: "",
  server: "",
  starCode: "",
  note: "",
  endsOn: "",
};

export interface PostFields {
  kind: PostKind;
  title: string;
  code: string;
  link: string;
  server: GameServer | "";
  starCode: string;
  note: string;
  endsOn: string | null;
}

export type PostError =
  | FriendCardError
  | "title"
  | "titleLong"
  | "postCode"
  | "invite"
  | "date";

export type PostCheck =
  | { ok: true; post: PostFields }
  | { ok: false; field: keyof PostDraft; error: PostError };

const CODE = /^[A-Za-z0-9][A-Za-z0-9-]{2,38}[A-Za-z0-9]$/;
const HOST = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
const UNSAFE_IN_LINK = /[\s<>"'`\\^{}|\u0000-\u001f\u007f]|[^\u0000-\u007f]/u;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

export function isPostKind(value: unknown): value is PostKind {
  return (POST_KINDS as readonly unknown[]).includes(value);
}

export function cleanPostCode(value: string): string | null {
  const code = value.trim();
  return CODE.test(code) ? code : null;
}

export function cleanHttpsLink(value: string): string | null {
  const link = value.trim();
  if (!link || link.length > POST_LINK_MAX || UNSAFE_IN_LINK.test(link)) return null;
  if (!link.startsWith("https://")) return null;
  let url: URL;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
  return HOST.test(url.hostname.toLowerCase()) ? link : null;
}

export function endDateFits(value: string, today: string): boolean {
  if (!DAY.test(value) || !DAY.test(today)) return false;
  const day = Date.parse(`${value}T00:00:00Z`);
  const start = Date.parse(`${today}T00:00:00Z`);
  if (Number.isNaN(day) || Number.isNaN(start)) return false;
  return day >= start && day <= start + EVENT_AHEAD_DAYS * DAY_MS;
}

export function checkPost(kind: PostKind, draft: PostDraft, today: string): PostCheck {
  const title = tidyText(draft.title);
  if (!title) return { ok: false, field: "title", error: "title" };
  const titleError = textError(title, POST_TITLE_MAX, "nameLong");
  if (titleError) {
    return { ok: false, field: "title", error: titleError === "nameLong" ? "titleLong" : titleError };
  }
  const post: PostFields = {
    kind,
    title,
    code: "",
    link: "",
    server: "",
    starCode: "",
    note: "",
    endsOn: null,
  };
  if (kind === "blueprint") {
    const code = cleanPostCode(draft.code);
    if (!code) return { ok: false, field: "code", error: "postCode" };
    post.code = code;
  } else if (kind === "event") {
    const link = cleanHttpsLink(draft.invite);
    const code = link ? null : cleanPostCode(draft.invite);
    if (!link && !code) return { ok: false, field: "invite", error: "invite" };
    post.link = link ?? "";
    post.code = code ?? "";
    if (draft.endsOn) {
      if (!endDateFits(draft.endsOn, today)) return { ok: false, field: "endsOn", error: "date" };
      post.endsOn = draft.endsOn;
    }
  } else {
    if (!isServer(draft.server)) return { ok: false, field: "server", error: "server" };
    const starCode = cleanStarCode(draft.starCode);
    if (!starCode) return { ok: false, field: "starCode", error: "code" };
    post.server = draft.server;
    post.starCode = starCode;
  }
  const note = tidyText(draft.note);
  const noteError = textError(note, FRIEND_NOTE_MAX, "noteLong");
  if (noteError) return { ok: false, field: "note", error: noteError };
  post.note = note;
  return { ok: true, post };
}

export function draftOfPost(post: {
  title: string;
  code: string;
  link: string;
  server: string;
  starCode: string;
  note: string;
  endsOn: string | null;
}): PostDraft {
  return {
    title: post.title,
    code: post.link ? "" : post.code,
    invite: post.link || post.code,
    server: post.server,
    starCode: post.starCode,
    note: post.note,
    endsOn: post.endsOn ?? "",
  };
}
