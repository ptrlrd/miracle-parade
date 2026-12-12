import { reportToken, isSitePath, safeSources, type AskReply, type AskSource } from "./ask-site";
import { ASSETS_URL } from "./site";

export const CHAT_KEEP = 20;
export const CHAT_STORAGE_KEY = "mp-ask-thread";
export const CHAT_ID_STORAGE_KEY = "mp-ask-chat";
const CHAT_ID = /^[A-Za-z0-9_-]{8,40}$/;

export function chatId(saved: string | null, make: () => string): string | null {
  if (saved && CHAT_ID.test(saved)) return saved;
  const fresh = make();
  return CHAT_ID.test(fresh) ? fresh : null;
}
export const POOL_KINDS = ["gifts", "where", "ingredients"] as const;
export type PoolKind = (typeof POOL_KINDS)[number];
export const FIXED_STARTERS = ["dough", "howTo"] as const;

export interface PoolStarter {
  kind: PoolKind;
  name: string;
}

export type ChatKind =
  | "question"
  | "answer"
  | "uncovered"
  | "declined"
  | "resting"
  | "wait"
  | "failed"
  | "support"
  | "sticker"
  | "stickerReply";

export const SENT_STICKERS = [
  "smile",
  "laugh",
  "sad",
  "cry",
  "shy",
  "upset",
  "cute",
  "stunned",
  "cool",
  "surprised",
  "puzzled",
  "hi",
  "thumb",
  "think",
  "clap",
] as const;
export type SentSticker = (typeof SENT_STICKERS)[number];
export const REPLY_STICKERS: readonly string[] = SENT_STICKERS;
export const STICKER_REPLY_DELAY = 700;
export const GREETING_STICKER = "hi";
const GREETING_TRIM = /^[\s.!！。？?~]+|[\s.!！。？?~]+$/g;
const GREETING_NAME = /\s*(trixie|kookoo)$/;
const GREETINGS: ReadonlySet<string> = new Set([
  "hi", "hii", "hiya", "hello", "helo", "hey", "heya", "yo", "howdy", "tala",
  "good morning", "good afternoon", "good evening", "gm", "morning",
  "你好", "您好", "嗨", "哈喽", "早安", "早上好", "晚上好",
  "hallo", "guten tag", "moin", "bonjour", "salut", "coucou", "halo", "hai", "ciao", "buongiorno",
  "こんにちは", "こんばんは", "おはよう", "やあ", "안녕", "안녕하세요", "olá", "ola", "oi", "bom dia",
  "привет", "здравствуйте", "hola", "buenas", "สวัสดี", "merhaba", "selam", "xin chào", "chào",
]);

export function isGreeting(text: string): boolean {
  const plain = text.toLowerCase().replace(GREETING_TRIM, "").replace(GREETING_NAME, "");
  return GREETINGS.has(plain.replace(GREETING_TRIM, ""));
}

export function isSentSticker(name: string): name is SentSticker {
  return (SENT_STICKERS as readonly string[]).includes(name);
}

export function stickerUrl(name: string): string {
  return `${ASSETS_URL}/emoji/${name}.webp`;
}

export function pickSticker(roll: number): string {
  return REPLY_STICKERS[Math.min(REPLY_STICKERS.length - 1, Math.max(0, Math.floor(roll * REPLY_STICKERS.length)))];
}

export interface ChatMessage {
  id: number;
  kind: ChatKind;
  text: string;
  sources: AskSource[];
  seconds: number;
  report: string | null;
  reported: boolean;
}

export interface AskHelper {
  slug: string;
  name: string;
  icon: string | null;
}

const KINDS: readonly string[] = [
  "question",
  "answer",
  "uncovered",
  "declined",
  "resting",
  "wait",
  "failed",
  "support",
  "sticker",
  "stickerReply",
];
const STICKER_KINDS: readonly string[] = ["sticker", "stickerReply"];
const CDN_ICON = /^https:\/\/[a-z0-9.-]+\/[A-Za-z0-9/_.%-]+\.(?:webp|png)$/;

function localized(value: unknown, locale: string): string {
  if (!value || typeof value !== "object") return "";
  const names = value as Record<string, unknown>;
  const text = names[locale] ?? names.eng ?? Object.values(names)[0];
  return typeof text === "string" ? text.trim() : "";
}

export function readHelper(data: unknown, locale: string): AskHelper | null {
  const raw = (data as { helper?: unknown } | null)?.helper;
  if (!raw || typeof raw !== "object") return null;
  const { slug, name, icon } = raw as { slug?: unknown; name?: unknown; icon?: unknown };
  const shown = localized(name, locale);
  if (typeof slug !== "string" || !shown) return null;
  return { slug, name: shown, icon: typeof icon === "string" && CDN_ICON.test(icon) ? icon : null };
}

export function readPool(data: unknown, locale: string): PoolStarter[] {
  const raw = (data as { starters?: unknown } | null)?.starters;
  if (!Array.isArray(raw)) return [];
  const pool: PoolStarter[] = [];
  for (const entry of raw.slice(0, 40)) {
    const { kind, name } = (entry ?? {}) as { kind?: unknown; name?: unknown };
    const shown = localized(name, locale);
    if (typeof kind !== "string" || !(POOL_KINDS as readonly string[]).includes(kind)) continue;
    if (!shown || shown.length > 80) continue;
    pool.push({ kind: kind as PoolKind, name: shown });
  }
  return pool;
}

export function pickStarter(pool: readonly PoolStarter[], roll: number): PoolStarter | null {
  if (pool.length === 0) return null;
  return pool[Math.min(pool.length - 1, Math.max(0, Math.floor(roll * pool.length)))];
}

export function nextId(thread: readonly ChatMessage[]): number {
  return thread.reduce((most, message) => Math.max(most, message.id), 0) + 1;
}

export function addMessage(
  thread: readonly ChatMessage[],
  message: Pick<ChatMessage, "kind" | "text"> & { sources?: AskSource[]; seconds?: number; report?: string | null },
): ChatMessage[] {
  const next: ChatMessage = {
    id: nextId(thread),
    kind: message.kind,
    text: message.text,
    sources: message.sources ?? [],
    seconds: message.seconds ?? 0,
    report: message.report ?? null,
    reported: false,
  };
  return [...thread, next].slice(-CHAT_KEEP);
}

export function supportExchange(thread: readonly ChatMessage[], asked: string): ChatMessage[] {
  return addMessage(addMessage(thread, { kind: "question", text: asked }), { kind: "support", text: "" });
}

export function markReported(thread: readonly ChatMessage[], id: number): ChatMessage[] {
  return thread.map((message) => (message.id === id ? { ...message, reported: true } : message));
}

export function replyMessage(reply: AskReply): Pick<ChatMessage, "kind" | "text" | "sources" | "report"> {
  return {
    kind: reply.kind,
    text: reply.kind !== "resting" && reply.written ? reply.answer : "",
    sources: reply.kind === "answer" || reply.kind === "resting" ? reply.sources : [],
    report: reply.report,
  };
}

export function readThread(raw: string | null): ChatMessage[] {
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const thread: ChatMessage[] = [];
  for (const entry of data) {
    const message = (entry ?? {}) as Partial<ChatMessage>;
    if (typeof message.kind !== "string" || !KINDS.includes(message.kind)) continue;
    if (message.kind === "wait") continue;
    if (typeof message.text !== "string" || message.text.length > 2000) continue;
    if (STICKER_KINDS.includes(message.kind) && !REPLY_STICKERS.includes(message.text)) continue;
    thread.push({
      id: thread.length + 1,
      kind: message.kind,
      text: message.text,
      sources: safeSources(message.sources).filter((source) => isSitePath(source.href)),
      seconds: 0,
      report: reportToken(message.report),
      reported: message.reported === true,
    });
  }
  return thread.slice(-CHAT_KEEP);
}

export function ringOffset(left: number, total: number, around: number): number {
  if (total <= 0 || left <= 0) return around;
  return around * (1 - Math.min(1, left / total));
}
