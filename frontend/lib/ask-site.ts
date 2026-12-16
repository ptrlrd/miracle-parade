export const ASK_DOCK_ID = "ask-dock";
export const ASK_QUESTION_MAX = 300;

export type AskKind = "answer" | "uncovered" | "declined" | "resting";
export const ASK_REPORT_REASONS = ["wrong", "missing", "off-topic", "other"] as const;
export type AskReportReason = (typeof ASK_REPORT_REASONS)[number];
export const ASK_REPORT_NOTE_MAX = 300;
const REPORT_TOKEN = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export function reportToken(value: unknown): string | null {
  return typeof value === "string" && REPORT_TOKEN.test(value) ? value : null;
}

export interface AskSource {
  title: string;
  href: string;
}

export interface AskReply {
  kind: AskKind;
  answer: string;
  sources: AskSource[];
  cached: boolean;
  cooldown: number;
  written: boolean;
  report: string | null;
}

export interface AskStatus {
  enabled: boolean;
  maxLength: number;
  cooldown: number;
  data: unknown;
}

export type AskOutcome =
  | { state: "reply"; reply: AskReply }
  | { state: "wait"; seconds: number }
  | { state: "off" }
  | { state: "failed"; message: string };

const SITE_PATH = /^\/(?!\/)[A-Za-z0-9/_.~%-]*$/;
const KINDS: readonly string[] = ["answer", "uncovered", "declined", "resting"];

export function isSitePath(href: unknown): href is string {
  return typeof href === "string" && href.length <= 300 && SITE_PATH.test(href);
}

export function safeSources(sources: unknown): AskSource[] {
  if (!Array.isArray(sources)) return [];
  const seen = new Set<string>();
  const kept: AskSource[] = [];
  for (const source of sources) {
    const { title, href } = (source ?? {}) as { title?: unknown; href?: unknown };
    if (!isSitePath(href) || typeof title !== "string" || !title.trim() || seen.has(href)) continue;
    seen.add(href);
    kept.push({ title: title.trim(), href });
  }
  return kept;
}

export function readReply(data: unknown): AskReply | null {
  if (!data || typeof data !== "object") return null;
  const raw = data as Record<string, unknown>;
  if (typeof raw.kind !== "string" || !KINDS.includes(raw.kind)) return null;
  if (typeof raw.answer !== "string") return null;
  const cooldown = typeof raw.cooldown === "number" && raw.cooldown > 0 ? Math.ceil(raw.cooldown) : 0;
  return {
    kind: raw.kind as AskKind,
    answer: raw.answer,
    sources: safeSources(raw.sources),
    cached: raw.cached === true,
    cooldown,
    written: raw.kind === "answer" || raw.via === "model" || raw.via === "cache",
    report: raw.kind === "resting" ? null : reportToken(raw.report),
  };
}

export function checkQuestion(text: string, max = ASK_QUESTION_MAX): { ok: true; question: string } | { ok: false; error: "empty" | "long" } {
  const question = text.split(/\s+/u).filter(Boolean).join(" ");
  if (!question) return { ok: false, error: "empty" };
  if (Array.from(question).length > max) return { ok: false, error: "long" };
  return { ok: true, question };
}

export function secondsLeft(until: number, now: number): number {
  return Math.max(0, Math.ceil((until - now) / 1000));
}

export function answerParagraphs(answer: string): string[] {
  return answer
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
}
