import { ApiError } from "@/lib/editor-api";

export const CONSENT_VERSION = 1;

export const FEATURES = ["checkin", "redeem"] as const;
export type Feature = (typeof FEATURES)[number];

export const NOTIFY_LEVELS = ["problems", "all", "off"] as const;
export type Notify = (typeof NOTIFY_LEVELS)[number];

export const PROBLEM_STATUSES = [
  "no_cookies",
  "cookies_rejected",
  "captcha",
  "too_frequent",
  "unknown_answer",
  "no_account",
  "linked_elsewhere",
  "consent_outdated",
  "stopped_too_often",
] as const;
export type ProblemStatus = (typeof PROBLEM_STATUSES)[number];

export const FEATURE_STATUSES = ["pending", "active", ...PROBLEM_STATUSES] as const;

export const RESUMABLE: readonly string[] = ["captcha", "too_frequent", "unknown_answer", "no_account"];

export const OUTCOMES = [
  "ok",
  "already_done",
  "not_done",
  "unconfirmed",
  "cookies_rejected",
  "cookies_missing",
  "captcha",
  "too_frequent",
  "no_account",
  "linked_elsewhere",
  "invalid_code",
  "expired",
  "used_up",
  "not_active",
  "wrong_region",
  "level_too_low",
  "cooldown",
  "timeout",
  "unavailable",
  "unreadable",
  "unknown",
  "not_available",
  "switched_off",
  "paused",
  "daily_limit",
  "shared_limit",
  "not_usable",
] as const;
export type Outcome = (typeof OUTCOMES)[number];

export const REASONS = [
  ...PROBLEM_STATUSES,
  "not_available",
  "not_linked",
  "already_done",
  "consent_changed",
  "stoken_refused",
  "missing_checkin_cookies",
  "missing_redeem_cookies",
  "different_accounts",
  "invalid_value",
  "invalid_code",
  "not_ready",
  "waiting",
  "all_paused",
  "daily_limit",
  "shared_limit",
  "links_used_up",
  "nothing_chosen",
  "nothing_to_try",
  "nothing_paused",
  "relink_needed",
  "signed_out",
  "too_many",
  "failed",
] as const;
export type Reason = (typeof REASONS)[number];

export interface HoyolabJob {
  id: string;
  kind: "verify" | Feature;
  source: "auto" | "site" | "discord";
  code: string | null;
  state: "queued" | "running" | "done" | "failed";
  result: string | null;
  createdAt: string;
  finishedAt: string | null;
}

export interface TriedCode {
  code: string;
  outcome: string;
  final: boolean;
  triedAt: string | null;
  nextTryAt: string | null;
}

export const LINK_SOURCES = ["site", "discord"] as const;
export type LinkSource = (typeof LINK_SOURCES)[number];

export type ProblemScope = Feature | "link";

export interface HoyolabLink {
  gameUid: string | null;
  region: string | null;
  source: LinkSource;
  consentVersion: number;
  linkedAt: string;
  notify: Notify;
  pausedUntil: string | null;
  manualRunsLeft: number;
  checkin: {
    auto: boolean;
    status: string;
    doneToday: boolean;
    skippedToday: boolean;
    lastDay: string | null;
    nextAt: string | null;
  };
  redeem: { auto: boolean; status: string; hasCookies: boolean; codes: TriedCode[] };
  problems: { feature: ProblemScope; status: string }[];
  jobs: HoyolabJob[];
}

export interface HoyolabStatus {
  available: boolean;
  consentVersion: number;
  worker: { online: boolean; pausedUntil: string | null; full: ProblemScope[]; resetsAt: string };
  link: HoyolabLink | null;
}

export interface HoyolabSettings {
  autoCheckin?: boolean;
  autoRedeem?: boolean;
  notify?: Notify;
}

export interface HoyolabLinkRequest {
  cookies: string;
  understood: true;
  ownAccount: true;
  consentVersion: number;
  autoCheckin: boolean;
  autoRedeem: boolean;
  notify: Notify;
}

export interface LinkChoices {
  understood: boolean;
  ownAccount: boolean;
  autoCheckin: boolean;
  autoRedeem: boolean;
}

export const NO_CHOICES: LinkChoices = {
  understood: false,
  ownAccount: false,
  autoCheckin: false,
  autoRedeem: false,
};

export type Stage = "closed" | "form" | "checking" | "limited" | "unreached" | "stopped" | "linked";

export function consentGiven(choices: LinkChoices): boolean {
  return choices.understood && choices.ownAccount;
}

export function featureChosen(choices: LinkChoices): boolean {
  return choices.autoCheckin || choices.autoRedeem;
}

export function nothingRuns(link: HoyolabLink): boolean {
  return !link.checkin.auto && !link.redeem.auto;
}

export function isUnfinished(job: HoyolabJob): boolean {
  return job.state === "queued" || job.state === "running";
}

const LIMITS: ReadonlySet<string | null> = new Set(["shared_limit", "daily_limit"]);

export function stageOf({ available, worker, link }: HoyolabStatus): Stage {
  if (!link) return available ? "form" : "closed";
  if (!available) return "stopped";
  if (link.checkin.status !== "pending" && link.redeem.status !== "pending") return "linked";
  const check = link.jobs.find((job) => job.kind === "verify" && isUnfinished(job));
  if (!check) return "unreached";
  return LIMITS.has(check.result) || (check.state === "queued" && worker.full.includes("link")) ? "limited" : "checking";
}

export function shownInSettings(status: HoyolabStatus | null): boolean {
  return status !== null && (status.available || status.link !== null);
}

export interface Problem {
  scope: ProblemScope;
  status: ProblemStatus;
}

function problemStatus(status: string): ProblemStatus {
  return PROBLEM_STATUSES.find((known) => known === status) ?? "unknown_answer";
}

export function problemsOf(link: HoyolabLink): Problem[] {
  const given = link.problems.map(({ feature, status }) => ({ scope: feature, status: problemStatus(status) }));
  if (link.gameUid !== null || given.some(({ scope }) => scope === "link")) return given;
  return [{ scope: "link", status: problemStatus(link.checkin.status) }];
}

export function canResume(problems: readonly Problem[]): boolean {
  return problems.some(({ status }) => RESUMABLE.includes(status));
}

export function outcomeWord(word: string | null): Outcome {
  return OUTCOMES.find((known) => known === word) ?? "unknown";
}

export function reasonOf(error: unknown): Reason {
  if (!(error instanceof ApiError)) return "failed";
  const known = REASONS.find((reason) => reason === error.reason);
  if (known) return known;
  if (error.status === 401) return "signed_out";
  return error.status === 429 ? "too_many" : "failed";
}

const QUICK_POLL_MS = 3000;
const CALM_POLL_MS = 10_000;
const IDLE_POLL_MS = 30_000;
const LIMITED_POLL_MS = 300_000;
const QUICK_FOR_MS = 60_000;

export function pollDelay(status: HoyolabStatus, waitedMs: number): number | null {
  const waiting = status.link?.jobs.some((job) => isUnfinished(job) && (job.kind === "verify" || job.source !== "auto"));
  if (!waiting) return null;
  if (stageOf(status) === "limited") return LIMITED_POLL_MS;
  if (!status.worker.online || status.worker.pausedUntil || status.link?.pausedUntil) return IDLE_POLL_MS;
  return waitedMs < QUICK_FOR_MS ? QUICK_POLL_MS : CALM_POLL_MS;
}

const SERVER_HINTS = [
  ["america", /usa|america/],
  ["europe", /euro|_eu/],
  ["asia", /asia/],
  ["tw", /cht|_tw|_hk/],
] as const;

export function serverOf(region: string | null): "america" | "europe" | "asia" | "tw" | null {
  const text = region?.toLowerCase() ?? "";
  return SERVER_HINTS.find(([, hint]) => hint.test(text))?.[0] ?? null;
}
