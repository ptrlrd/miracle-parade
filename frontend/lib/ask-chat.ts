import { isSitePath, safeSources, type AskReply, type AskSource } from "./ask-site";

export const CHAT_KEEP = 20;
export const CHAT_STORAGE_KEY = "mp-ask-thread";
export const STARTERS = ["gifts", "where", "howTo", "currencies"] as const;
export type Starter = (typeof STARTERS)[number];

export type ChatKind =
  | "question"
  | "answer"
  | "uncovered"
  | "declined"
  | "resting"
  | "wait"
  | "failed"
  | "support";

export interface ChatMessage {
  id: number;
  kind: ChatKind;
  text: string;
  sources: AskSource[];
  seconds: number;
}

export interface AskHelper {
  slug: string;
  name: string;
  icon: string | null;
}

export interface AskExamples {
  neighbor?: string;
  creature?: string;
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
];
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

export function readExamples(data: unknown, locale: string): AskExamples {
  const raw = (data as { examples?: unknown } | null)?.examples;
  if (!raw || typeof raw !== "object") return {};
  const { neighbor, creature } = raw as { neighbor?: unknown; creature?: unknown };
  const out: AskExamples = {};
  if (localized(neighbor, locale)) out.neighbor = localized(neighbor, locale);
  if (localized(creature, locale)) out.creature = localized(creature, locale);
  return out;
}

export function startersFor(examples: AskExamples): Starter[] {
  return STARTERS.filter(
    (starter) =>
      (starter !== "gifts" || Boolean(examples.neighbor)) &&
      (starter !== "where" || Boolean(examples.creature)),
  );
}

export function nextId(thread: readonly ChatMessage[]): number {
  return thread.reduce((most, message) => Math.max(most, message.id), 0) + 1;
}

export function addMessage(
  thread: readonly ChatMessage[],
  message: Omit<ChatMessage, "id" | "sources" | "seconds"> & { sources?: AskSource[]; seconds?: number },
): ChatMessage[] {
  const next: ChatMessage = {
    id: nextId(thread),
    kind: message.kind,
    text: message.text,
    sources: message.sources ?? [],
    seconds: message.seconds ?? 0,
  };
  return [...thread, next].slice(-CHAT_KEEP);
}

export function supportExchange(thread: readonly ChatMessage[], asked: string): ChatMessage[] {
  return addMessage(addMessage(thread, { kind: "question", text: asked }), { kind: "support", text: "" });
}

export function replyMessage(reply: AskReply): Pick<ChatMessage, "kind" | "text" | "sources"> {
  return {
    kind: reply.kind,
    text: reply.kind !== "resting" && reply.written ? reply.answer : "",
    sources: reply.kind === "answer" || reply.kind === "resting" ? reply.sources : [],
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
    thread.push({
      id: thread.length + 1,
      kind: message.kind,
      text: message.text,
      sources: safeSources(message.sources).filter((source) => isSitePath(source.href)),
      seconds: 0,
    });
  }
  return thread.slice(-CHAT_KEEP);
}

export function ringOffset(left: number, total: number, around: number): number {
  if (total <= 0 || left <= 0) return around;
  return around * (1 - Math.min(1, left / total));
}
