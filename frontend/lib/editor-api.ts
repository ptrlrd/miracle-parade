import { readReply, type AskOutcome, type AskStatus } from "@/lib/ask-site";
import type { CardThemeId } from "@/lib/share-card/card-themes";
import {
  blueprintParams,
  type Blueprint,
  type BlueprintComment,
  type BlueprintDetail,
  type BlueprintFields,
  type OutfitFields,
  type PostKind as MiniCornerKind,
  type CollectionPage,
  type CollectionSummary,
  type CreatorPage,
  type CreatorProfile,
  type CreatorProfileFields,
  type MyCollection,
  type SiteNotification,
  type SocialMe,
  type BlueprintPage,
  type BlueprintQuery,
  type MyBlueprints,
  type OwnBlueprint,
} from "@/lib/blueprints";
import type { Look } from "@/lib/character";
import type { HoyolabJob, HoyolabLinkRequest, HoyolabSettings, HoyolabStatus } from "@/lib/hoyolab";
import { holdKeepalive } from "@/lib/keepalive";
import type { UidPreview } from "@/lib/uid-import";
import type { FriendCardFields } from "@/lib/friend-card";
import type { PostFields, PostKind } from "@/lib/code-post";
import type { MarketDashboard } from "@/lib/market-admin";
import type { PlayerProfile } from "@/lib/player-profile";
import type { PhotoRecipe } from "@/lib/passport-recipe";
import type { MarketEntity, MarketListingFields, MarketScan } from "@/lib/market-board";
import type { OfferSource, OfficialPosts, PlanetScanRun, PlanetScanState, PriceSource } from "@/lib/planet-scan";
import type { PageKind } from "@/lib/entity-links";
import type { TradeFields, TradeKind, TradeReportReason } from "@/lib/trade";
import type { Entity, EntityKind, IsletMarker, Localized, Visibility } from "@/types/game-data";

export type Role = "member" | "editor" | "admin";

export interface Me {
  user: {
    id: string;
    username: string;
    discordId?: string;
    avatar?: string | null;
    role: Role;
    isBot: boolean;
  };
  permissions: {
    edit: boolean;
    publishDirectly: boolean;
    review: boolean;
  };
  csrfToken: string | null;
}

export interface PlanetProfile {
  name: string;
  galaxy: string;
  found: Record<string, string>;
  stars?: Record<string, { level: 0 | 1 | 2 | 3; radiant: boolean }>;
  daily: { day: string; done: string[]; custom: string[]; otherDays?: { day: string; done: string[] }[] };
  character?: Look;
  player?: PlayerProfile;
}

export interface DailyChanges {
  day?: string;
  add?: string[];
  remove?: string[];
  addCustom?: string[];
  removeCustom?: string[];
}

export type PushTopic = "reset" | "market";

export interface PushState {
  available: boolean;
  publicKey: string;
  endpoints: string[];
  marketEndpoints: string[];
}

export interface PushKeys {
  endpoint: string;
  p256dh: string;
  auth: string;
  locale: string;
  resetHour: number;
  topic: PushTopic;
}

export type EditorEntity = Entity & {
  localeLocks: Record<string, string[]>;
  pendingEdits: number;
};

export interface Change {
  path: string;
  before: unknown;
  after: unknown;
  game?: unknown;
}

export interface IsletChoice {
  id: string;
  name: Localized;
  stars: number;
  chests: number;
}

export type RevisionStatus = "pending" | "approved" | "rejected" | "reverted";

export interface RevisionUser {
  id: string;
  username: string;
  isBot: boolean;
}

export interface Revision {
  id: string;
  entity: {
    id: string;
    kind: PageKind;
    slug: string | null;
    name: Localized;
    visibility: Visibility;
    section?: string;
    sectionSlug?: string;
  };
  action: "edit" | "visibility" | "revert" | "import";
  status: RevisionStatus;
  byBot: boolean;
  author: RevisionUser | null;
  comment: string;
  diff: Change[];
  reviewer: RevisionUser | null;
  reviewNote: string | null;
  revertsId: string | null;
  createdAt: string;
  reviewedAt: string | null;
}

export interface EditBody {
  name?: Record<string, string | null>;
  description?: Record<string, string | null>;
  notes?: Record<string, string | null>;
  override?: Record<string, unknown>;
  markers?: Record<string, IsletMarker | null>;
  comment?: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly retryAfter?: number,
    readonly reason?: string,
    readonly starCode?: string,
  ) {
    super(message);
  }
}

export interface OverlayLinkState {
  status: "pending" | "approved" | "claimed" | "expired";
  expiresAt: string;
  handoff: boolean;
}

export interface OverlayApproval {
  handoff: { port: number; grant: string } | null;
}

export const UNINSTALL_FEEDBACK_PATH = "/api/editor/uninstall-feedback";

export interface UninstallAnswer {
  id: string;
  createdAt: string;
  reason: string | null;
  reasonDetail: string | null;
  rating: number | null;
  improvement: string | null;
  wouldReturn: string | null;
  appVersion: string | null;
  lang: string | null;
}

export interface UninstallSummary {
  total: number;
  reasons: Record<string, number>;
  wouldReturn: Record<string, number>;
  averageRating: number | null;
  recent: UninstallAnswer[];
}

let csrfToken: string | null = null;

export function setCsrfToken(token: string | null): void {
  csrfToken = token;
}

async function call<T>(
  method: "GET" | "POST",
  path: string,
  body?: unknown,
  extraHeaders: Record<string, string> = {},
  signal?: AbortSignal,
  keepalive = false,
): Promise<T> {
  const headers: Record<string, string> = { accept: "application/json", ...extraHeaders };
  if (method === "POST") {
    headers["content-type"] = "application/json";
    if (csrfToken) headers["x-csrf-token"] = csrfToken;
  }
  const content = method === "POST" ? JSON.stringify(body ?? {}) : undefined;
  const release = keepalive && content !== undefined ? holdKeepalive(content) : null;
  const response = await fetch(path, {
    method,
    headers,
    credentials: "same-origin",
    cache: "no-store",
    body: content,
    signal,
    keepalive: release !== null,
  }).finally(() => release?.());
  if (!response.ok) {
    let message = "";
    let reason: string | undefined;
    let starCode: string | undefined;
    try {
      const data: unknown = await response.json();
      const given = (data as { reason?: unknown } | null)?.reason;
      if (typeof given === "string") reason = given;
      const code = (data as { starCode?: unknown } | null)?.starCode;
      if (typeof code === "string") starCode = code;
      const detail = (data as { detail?: unknown } | null)?.detail;
      if (typeof detail === "string") message = detail;
      else if (Array.isArray(detail)) {
        message = detail
          .map((item: { msg?: string }) => item?.msg)
          .filter(Boolean)
          .join(" ");
      }
    } catch {
    }
    const waited = Number(response.headers.get("retry-after"));
    const retryAfter = Number.isFinite(waited) && waited > 0 ? waited : undefined;
    throw new ApiError(response.status, message, retryAfter, reason, starCode);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export async function askSiteStatus(): Promise<AskStatus | null> {
  try {
    const response = await fetch("/api/editor/ask/status", {
      headers: { accept: "application/json" },
      credentials: "same-origin",
    });
    if (!response.ok) return null;
    const data = (await response.json()) as Partial<AskStatus> | null;
    if (!data || data.enabled !== true) return null;
    return {
      enabled: true,
      maxLength: typeof data.maxLength === "number" ? data.maxLength : 0,
      cooldown: typeof data.cooldown === "number" ? data.cooldown : 0,
      data,
    };
  } catch {
    return null;
  }
}

export function askSiteSupport(lang: string, chat: string | null): void {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (csrfToken) headers["x-csrf-token"] = csrfToken;
  void fetch("/api/editor/ask/support", {
    method: "POST",
    headers,
    credentials: "same-origin",
    cache: "no-store",
    keepalive: true,
    body: JSON.stringify(chat ? { lang, chat } : { lang }),
  }).catch(() => undefined);
}

export function askSiteSticker(sticker: string, lang: string): void {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (csrfToken) headers["x-csrf-token"] = csrfToken;
  void fetch("/api/editor/ask/sticker", {
    method: "POST",
    headers,
    credentials: "same-origin",
    cache: "no-store",
    keepalive: true,
    body: JSON.stringify({ sticker, lang }),
  }).catch(() => undefined);
}

export async function askSiteReport(
  token: string,
  reason: string | null,
  note: string,
): Promise<"ok" | "already" | "limit" | "failed"> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (csrfToken) headers["x-csrf-token"] = csrfToken;
  try {
    const response = await fetch("/api/editor/ask/report", {
      method: "POST",
      headers,
      credentials: "same-origin",
      cache: "no-store",
      body: JSON.stringify({ token, reason, note: note.trim() }),
    });
    if (response.ok) return "ok";
    if (response.status === 409) return "already";
    return response.status === 429 ? "limit" : "failed";
  } catch {
    return "failed";
  }
}

export async function askSiteQuestion(question: string, lang: string, chat: string | null = null): Promise<AskOutcome> {
  const headers: Record<string, string> = {
    accept: "application/json",
    "content-type": "application/json",
  };
  if (csrfToken) headers["x-csrf-token"] = csrfToken;
  try {
    const response = await fetch("/api/editor/ask/question", {
      method: "POST",
      headers,
      credentials: "same-origin",
      cache: "no-store",
      body: JSON.stringify(chat ? { question, lang, chat } : { question, lang }),
    });
    const data: unknown = await response.json().catch(() => null);
    if (response.status === 429) {
      const wait = (data as { wait?: unknown } | null)?.wait;
      return { state: "wait", seconds: typeof wait === "number" && wait > 0 ? Math.ceil(wait) : 60 };
    }
    if (response.status === 503) return { state: "off" };
    if (!response.ok) {
      const detail = (data as { detail?: unknown } | null)?.detail;
      return { state: "failed", message: typeof detail === "string" ? detail : "" };
    }
    const reply = readReply(data);
    return reply ? { state: "reply", reply } : { state: "failed", message: "" };
  } catch {
    return { state: "failed", message: "" };
  }
}

const enc = encodeURIComponent;

function query(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

export interface SiteStats {
  accounts: {
    total: number;
    newToday: number;
    newThisWeek: number;
    activeThisWeek: number;
    withPlanet: number;
    byRole: Partial<Record<Role, number>>;
  };
  sessions: number;
  pushSubscriptions: number;
  edits: { pending: number; byPeople: number };
  signups: { date: string; count: number }[];
  insights: {
    days: number;
    views: { today: number; week: number; byDay: { date: string; count: number }[] };
    pages: { path: string; views: number }[];
    languages: { lang: string; views: number }[];
    searches: { week: number; top: SearchTotal[]; empty: SearchTotal[] };
  };
  scans: ScanReport;
  discordBot: BotReport | null;
}

export interface LookScanItem {
  how: "name" | "icon" | "visual";
  tab: string;
  slot: string;
  name: string;
  label: string;
  sure: boolean;
  confidence: number;
  refs: string[];
  layer: "base" | "outer";
  alternatives: { ref: string; label: string }[];
  setPieces: string[] | null;
}

export interface LookScan {
  id: string | null;
  pictures: { kind: "dressUp" | "other" | "skipped" | "failed"; tab: string | null; name: string | null }[];
  items: LookScanItem[];
  skin: number | null;
  colors: { target: "hair" | "eyes"; hex: string }[];
  unmatched: { tab: string; name: string }[];
  skipped: { slot: string; reason: "covered" | "appearance" }[];
}

export interface ScanReport {
  today: number;
  week: number;
  month: number;
  byDay: { date: string; count: number }[];
  bySource: Record<string, number>;
  pictures: { dressUp: number; ordinary: number };
  slots: { name: number; icon: number; visual: number; nothing: number; covered: number };
  confidence: number | null;
  applyRate: number | null;
  correctionRate: number | null;
  errors: number;
  limited: number;
  medianMs: number | null;
}

export interface BotReport {
  servers: number;
  members: number;
  commandsDay: number;
  commandsWeek: number;
  topCommands: [string, number][];
  largestServers: { name: string; members: number }[];
  latencyMs: number;
  startedAt: string;
  version: string;
  reportedAt: string;
  stale: boolean;
}

export interface SearchTotal {
  query: string;
  searches: number;
  empty: number;
  clicked: number;
}

export interface FriendCard extends FriendCardFields {
  id: string;
  postedOn: string;
  profile: string | null;
}

export interface OwnFriendCard extends FriendCard {
  expiresOn: string;
}

export interface QuestionSummary {
  id: string;
  title: string;
  author: string;
  askedAt: string;
  activeAt: string;
  replies: number;
}

export interface QuestionReplyEntry {
  id: string;
  body: string;
  author: string;
  postedAt: string;
  mine: boolean;
}

export interface QuestionThread {
  question: QuestionSummary & { body: string; mine: boolean };
  replies: QuestionReplyEntry[];
  full: boolean;
}

export interface AskVia {
  notes: number;
  cache: number;
  model: number;
}

export const ASK_LOG_RANGES = [1, 7, 30, 0] as const;
export const ASK_LOG_KINDS = ["answer", "uncovered", "declined", "resting", "error", "support"] as const;
export const ASK_LOG_VIAS = ["notes", "cache", "model", "none"] as const;
export type AskLogSource = "site" | "discord" | "overlay";
export const ASK_LOG_ENTRIES = ["command", "dm", "mention"] as const;
export type AskLogEntry = (typeof ASK_LOG_ENTRIES)[number];
export type AskLogKind = (typeof ASK_LOG_KINDS)[number];
export type AskLogVia = (typeof ASK_LOG_VIAS)[number];

export interface AskLogFilters {
  days: (typeof ASK_LOG_RANGES)[number];
  q: string;
  kind: string;
  via: string;
  lang: string;
  reported?: boolean;
  source?: AskLogSource;
  offset: number;
}

export interface AskLogRow {
  id: string;
  at: string;
  question: string;
  locale: string;
  kind: AskLogKind;
  via: AskLogVia;
  answer: string;
  sources: string[];
  score: number | null;
  ms: number;
  modelMs: number | null;
  upstreamMs: number | null;
  reasoningTokens: number | null;
  chat: string | null;
  source: AskLogSource;
  entry: AskLogEntry | null;
  reportedAt: string | null;
  reportReason: string | null;
  reportNote: string;
  handledAt: string | null;
}

export interface AskLogGroup {
  question: string;
  locale: string;
  count: number;
  last: string;
  kinds: Record<string, number>;
  via: Record<AskLogVia, number>;
  lowestScore: number | null;
}

export interface AskLogBoard {
  days: number;
  source: AskLogSource;
  keepDays: number;
  lowScore: number;
  totals: {
    questions: number;
    chats: number;
    support: number;
    via: Record<AskLogVia, number>;
    kind: Record<string, number>;
    medianMs: number | null;
    slowestMs: number | null;
    modelCalls: number;
    medianModelMs: number | null;
    medianUpstreamMs: number | null;
    medianOwnMs: number | null;
    reasoningTokens: number;
    entries: Record<AskLogEntry, number>;
    byDay: { date: string; questions: number; model: number; unanswered: number }[];
  };
  reported: AskLogRow[];
  handled: AskLogRow[];
  gaps: AskLogGroup[];
  mostAsked: AskLogGroup[];
  recent: AskLogRow[];
  more: boolean;
  offset: number;
  locales: string[];
}

export interface AskStickersSent {
  days: number;
  total: number;
  bySticker: { sticker: string; count: number }[];
}

export const ASK_REPORTS_CHANGED = "mp-ask-reports";

export function askLogCsvHref(filters: AskLogFilters): string {
  return `/api/editor/ask/log.csv${query({ ...filters, reported: filters.reported ? "true" : undefined, offset: undefined })}`;
}

export interface AskedQuestionRow {
  question: string;
  locale: string;
  hits: number;
  covered: boolean;
  via?: AskVia;
  lastAsked: string | null;
}

export interface TradeListing {
  id: string;
  kind: TradeKind;
  item: { id: string; kind: string; slug: string; name: Localized; icon: string | null };
  quantity: number;
  price: number | null;
  server: string;
  starCode: string;
  note: string;
  postedOn: string;
  expiresOn: string;
}

export interface OwnTradeListing extends TradeListing {
  hidden: boolean;
}

export interface ReportedTrade extends TradeListing {
  listingId: string;
  hidden: boolean;
  reports: { reason: TradeReportReason; note: string; createdAt: string }[];
}

export interface CatchEntry {
  id: string;
  sizeCm: number;
  name: string | null;
  caughtOn: string;
  caughtAt: string;
}

export interface TopCatch extends CatchEntry {
  creature: { id: string; slug: string; name: Localized; category: string; icon: string | null };
}

export interface CreatureCatches {
  creature: TopCatch["creature"];
  range: { min: number; max: number } | null;
  records: CatchEntry[];
}

export interface OwnCatch {
  id: string;
  creature: string;
  sizeCm: number;
  anonymous: boolean;
  caughtOn: string;
  caughtAt: string;
}

export interface CommunityPost extends PostFields {
  id: string;
  postedOn: string;
}

export interface OwnCommunityPost extends CommunityPost {
  expiresOn: string;
}

export interface MarketPlanet extends OfferSource {
  listingId: string | null;
  starCode: string;
  name: string;
  savedAt: string;
}

export interface MarketPricedPlanet extends MarketPlanet {
  price: number;
}

export interface MarketCropEntry {
  id: string;
  name: Localized;
  entity: MarketEntity | null;
  icon: string | null;
  base: number | null;
  min: number;
  max: number;
  wanted: boolean;
  best: number | null;
  planets: number;
  offers: MarketPricedPlanet[];
}

export interface MarketShopEntry extends MarketEntity {
  name: Localized;
  price: number | null;
  best: number | null;
  planets: number;
  offers: (MarketPlanet & { price: number | null })[];
}

export interface MarketPartner {
  cropPlanets: number;
  cropsCheckedAt: string | null;
  cropsSince: string | null;
  cropsUntil: string | null;
  shopPlanets: number;
  shopCheckedAt: string | null;
  shopSince: string | null;
  shopUntil: string | null;
}

export interface MarketOffersPage {
  planets: number;
  listed: number;
  complete: boolean;
  offers: (MarketPlanet & { price: number | null })[];
  next: number | null;
}

export interface MarketBoardData {
  server: string;
  now: string;
  cropsSince: string;
  cropsUntil: string;
  shopSince: string;
  shopUntil: string;
  planets: number;
  shopPlanets: number;
  wanted: string[][];
  crops: MarketCropEntry[];
  shop: MarketShopEntry[];
  shopItems: number;
  partner: MarketPartner | null;
}

export interface OwnMarketListing extends Omit<MarketListingFields, "shop">, PriceSource {
  id: string;
  shop: string[];
  shopPrices: Record<string, number>;
  savedAt: string;
  expiresAt: string;
  cropsExpired: boolean;
  shopExpired: boolean;
  hidden: boolean;
  kind: "passport" | "minimal";
  photo: string;
}

export interface PassportPrices {
  server: string | null;
  crops: { id: string; price: number }[];
}

export interface MarketCatalogCrop {
  id: string;
  name: Localized;
  min: number;
  max: number;
}

export interface PassportState {
  prices: PassportPrices;
  activities: string[];
  photo: string;
  recipe: unknown;
  token: string;
  showUid: boolean;
  shape: "wide" | "tall";
  theme: CardThemeId;
  hasUid: boolean;
  kind: "passport" | "minimal";
}

export interface AnonymousPassportState extends Omit<PassportState, "photo" | "recipe"> {
  player: PlayerProfile;
  planetName: string;
  friends: string[];
  expiresAt: string;
  look: Look | null;
  frame: boolean;
  hidden?: boolean;
}

export interface AnonymousPassportBody {
  player: PlayerProfile;
  planetName: string;
  friends: string[];
  showUid: boolean;
  shape: "wide" | "tall";
  theme: CardThemeId;
  look?: Look;
  clearLook?: boolean;
  frame?: boolean;
  prices?: { server: string; crops: { id: string; price: number }[] };
  activities?: string[];
}

export interface VisitorPassportRow {
  id: string;
  token: string;
  name: string;
  starCode: string;
  server: string;
  createdAt: string;
  savedAt: string;
  expiresAt: string;
  reports: number;
  hidden: boolean;
}

export interface ClaimedPassport extends PassportState {
  player: PlayerProfile | null;
  planetName: string;
  character?: Look | null;
  friendsRefused?: string;
}

export const MARKET_REPORT_REASONS = [
  "wrong_price",
  "wrong_items",
  "bad_code",
  "offensive_name",
  "bad_photo",
  "other",
] as const;
export type MarketReportReason = (typeof MARKET_REPORT_REASONS)[number];

export interface ReportedListing {
  listingId: string;
  photo: string;
  starCode: string;
  server: string;
  name: string;
  crops: string[];
  shop: string[];
  savedAt: string;
  hidden: boolean;
  reports: { reason: MarketReportReason; note: string; createdAt: string }[];
}

export interface ReportedCode {
  code: string;
  reports: number;
  lastReportedAt: string;
}

const MARKET_TOKEN_HEADER = "x-market-token";

function marketToken(token: string): Record<string, string> {
  return token ? { [MARKET_TOKEN_HEADER]: token } : {};
}

export const editorApi = {
  hoyolabStatus: () => call<HoyolabStatus>("GET", "/api/editor/hoyolab"),
  linkHoyolab: (body: HoyolabLinkRequest) => call<HoyolabStatus>("POST", "/api/editor/hoyolab/link", body),
  changeHoyolab: (body: HoyolabSettings) => call<HoyolabStatus>("POST", "/api/editor/hoyolab/settings", body),
  checkInHoyolab: () => call<{ jobs: HoyolabJob[] }>("POST", "/api/editor/hoyolab/checkin"),
  redeemHoyolab: () => call<{ jobs: HoyolabJob[] }>("POST", "/api/editor/hoyolab/redeem"),
  resumeHoyolab: () => call<HoyolabStatus>("POST", "/api/editor/hoyolab/resume"),
  unlinkHoyolab: () => call<{ unlinked: boolean }>("POST", "/api/editor/hoyolab/unlink"),
  marketBoard: (server: string, locale: string, shopLimit: number) =>
    call<MarketBoardData>("GET", `/api/editor/market/board${query({ server, langs: locale, shopLimit })}`),
  marketOffers: (server: string, item: string, offset: number) =>
    call<MarketOffersPage>("GET", `/api/editor/market/offers${query({ server, item, offset })}`),
  myMarketListing: (token: string) =>
    call<{ listing: OwnMarketListing | null; planetScan: PlanetScanState }>(
      "GET",
      "/api/editor/market/mine",
      undefined,
      marketToken(token),
    ),
  planetScan: (token: string) =>
    call<PlanetScanState & { listing: OwnMarketListing | null }>(
      "GET",
      "/api/editor/market/planet-scan",
      undefined,
      marketToken(token),
    ),
  newDeviceKey: () => call<{ token: string }>("POST", "/api/editor/market/device-key"),
  startPlanetScan: (
    body: { starCode: string; name: string; keep: boolean; overwrite: boolean },
    token: string,
  ) =>
    call<{ scan: PlanetScanRun; token: string | null }>(
      "POST",
      "/api/editor/market/planet-scan",
      body,
      marketToken(token),
    ),
  stopPlanetScan: (token: string) =>
    call<PlanetScanState>("POST", "/api/editor/market/planet-scan/stop", {}, marketToken(token)),
  keepPlanetListed: (keep: boolean, token: string) =>
    call<PlanetScanState>("POST", "/api/editor/market/planet-scan/keep", { keep }, marketToken(token)),
  officialPosts: (server: string, uid: string) =>
    call<OfficialPosts>("POST", "/api/editor/market/official-posts", { server, uid }),
  saveMarketListing: (body: MarketListingFields, token: string, overwrite = false) =>
    call<{ listing: OwnMarketListing; token: string | null }>(
      "POST",
      "/api/editor/market/mine",
      overwrite ? { ...body, overwrite } : body,
      marketToken(token),
    ),
  setPassportUid: (showUid: boolean) =>
    call<PassportState>("POST", "/api/editor/market/passport", { showUid }),
  setPassportShape: (shape: "wide" | "tall") =>
    call<PassportState>("POST", "/api/editor/market/passport", { shape }),
  setPassportPrices: (server: string, crops: { id: string; price: number }[]) =>
    call<PassportState>("POST", "/api/editor/market/passport/prices", { server, crops }),
  marketCatalogCrops: () =>
    call<{ crops: MarketCatalogCrop[] }>("GET", "/api/editor/market/catalog"),
  setPassportActivities: (activities: string[]) =>
    call<PassportState>("POST", "/api/editor/market/passport", { activities }),
  setPassportTheme: (theme: CardThemeId) =>
    call<PassportState>("POST", "/api/editor/market/passport", { theme }),
  passportState: () => call<PassportState>("GET", "/api/editor/market/passport"),
  anonymousPassport: (token: string) =>
    call<{ passport: AnonymousPassportState | null }>(
      "GET",
      "/api/editor/market/anonymous-passport",
      undefined,
      marketToken(token),
    ),
  saveAnonymousPassport: (body: AnonymousPassportBody, token: string) =>
    call<{ passport: AnonymousPassportState; token: string | null }>(
      "POST",
      "/api/editor/market/anonymous-passport",
      body,
      marketToken(token),
    ),
  deleteAnonymousPassport: (token: string) =>
    call<{ passport: null }>(
      "POST",
      "/api/editor/market/anonymous-passport/delete",
      {},
      marketToken(token),
    ),
  claimAnonymousPassport: (token: string, overwrite: boolean) =>
    call<ClaimedPassport>(
      "POST",
      "/api/editor/market/anonymous-passport/claim",
      { overwrite },
      marketToken(token),
    ),
  setPassportPhoto: (data: string, recipe: PhotoRecipe | null = null) =>
    call<PassportState>("POST", "/api/editor/market/passport/photo", recipe ? { data, recipe } : { data }),
  removePassportPhoto: () => call<PassportState>("POST", "/api/editor/market/passport/photo/remove", {}),
  removeMarketPhoto: (listingId: string) =>
    call<{ removed: string }>("POST", `/api/editor/market/listings/${enc(listingId)}/photo/remove`),
  scanMarketPicture: (data: string, server: string) =>
    call<MarketScan>("POST", "/api/editor/market/scan", {
      data,
      ...(server ? { server } : {}),
    }),
  deleteMarketListing: (token: string) =>
    call<{ listing: null }>("POST", "/api/editor/market/mine/delete", {}, marketToken(token)),
  reportMarketListing: (listingId: string, body: { reason: MarketReportReason; note: string }) =>
    call<{ reported: string }>(
      "POST",
      `/api/editor/market/listings/${enc(listingId)}/report`,
      body,
    ),
  marketDashboard: (params: { server: string; crop: string; days: number }) =>
    call<MarketDashboard>("GET", `/api/editor/market/dashboard${query(params)}`),
  visitorPassports: () =>
    call<{ passports: VisitorPassportRow[]; hideAt: number }>("GET", "/api/editor/market/anonymous-passports"),
  deleteVisitorPassport: (token: string) =>
    call<{ deleted: string }>("POST", `/api/editor/market/anonymous-passports/${enc(token)}/delete`, {}),
  marketReports: () =>
    call<{ listings: ReportedListing[]; hideAt: number }>("GET", "/api/editor/market/reports"),
  dismissMarketReports: (listingId: string) =>
    call<{ dismissed: string }>(
      "POST",
      `/api/editor/market/listings/${enc(listingId)}/dismiss-reports`,
    ),
  reportCode: (code: string) => call<{ reported: string }>("POST", `/api/editor/codes/${enc(code)}/report`),
  codeReports: () => call<{ codes: ReportedCode[] }>("GET", "/api/editor/codes/reports"),
  clearCodeReports: (code: string) =>
    call<{ cleared: string }>("POST", `/api/editor/codes/${enc(code)}/reports/clear`),
  expireCode: (code: string) =>
    call<{ expired: string; until: string }>("POST", `/api/editor/codes/${enc(code)}/expire`),
  removeMarketListing: (listingId: string) =>
    call<{ removed: string }>("POST", `/api/editor/market/listings/${enc(listingId)}/remove`),
  friendCards: (
    params: { server?: string; galaxy?: string; language?: string; looking?: string; time?: string; adults?: string } = {},
  ) =>
    call<{ cards: FriendCard[]; limit: number }>("GET", `/api/editor/friends/cards${query(params)}`),
  myFriendCard: () => call<{ card: OwnFriendCard | null }>("GET", "/api/editor/friends/mine"),
  saveFriendCard: (body: FriendCardFields) =>
    call<{ card: OwnFriendCard }>("POST", "/api/editor/friends/mine", body),
  deleteFriendCard: () => call<{ card: null }>("POST", "/api/editor/friends/mine/delete"),
  removeFriendCard: (cardId: string) =>
    call<{ removed: string }>("POST", `/api/editor/friends/cards/${enc(cardId)}/remove`),
  askLog: (filters: AskLogFilters) =>
    call<AskLogBoard>(
      "GET",
      `/api/editor/ask/log${query({ ...filters, reported: filters.reported ? "true" : undefined })}`,
    ),
  askStickersSent: (days: AskLogFilters["days"]) =>
    call<AskStickersSent>("GET", `/api/editor/ask/log/stickers${query({ days })}`),
  askReportsOpen: () => call<{ open: number }>("GET", "/api/editor/ask/log/reports/count"),
  askReportHandled: (id: string, handled: boolean) =>
    call<AskLogRow>("POST", `/api/editor/ask/log/report/${enc(id)}/handled`, { handled }),
  askLogChat: (chat: string) =>
    call<{ chat: string; rows: AskLogRow[] }>("GET", `/api/editor/ask/log/chat/${enc(chat)}`),
  askTop: () =>
    call<{ enabled: boolean; via?: AskVia; questions: AskedQuestionRow[] }>("GET", "/api/editor/ask/top"),
  questions: (params: { q?: string; offset?: number } = {}) =>
    call<{ questions: QuestionSummary[]; more: boolean; page: number }>(
      "GET",
      `/api/editor/questions/list${query(params)}`,
    ),
  question: (id: string) => call<QuestionThread>("GET", `/api/editor/questions/${enc(id)}`),
  askQuestion: (body: { title: string; body: string }) =>
    call<{ question: QuestionSummary & { body: string } }>("POST", "/api/editor/questions/ask", body),
  replyToQuestion: (id: string, body: string) =>
    call<{ reply: QuestionReplyEntry }>("POST", `/api/editor/questions/${enc(id)}/replies`, { body }),
  deleteQuestion: (id: string) =>
    call<{ deleted: string }>("POST", `/api/editor/questions/${enc(id)}/delete`),
  deleteQuestionReply: (id: string) =>
    call<{ deleted: string }>("POST", `/api/editor/questions/replies/${enc(id)}/delete`),
  tradeListings: (params: { kind?: string; server?: string; q?: string } = {}) =>
    call<{ listings: TradeListing[]; limit: number }>("GET", `/api/editor/trades/list${query(params)}`),
  myTradeListings: () =>
    call<{ listings: OwnTradeListing[]; perKind: number }>("GET", "/api/editor/trades/mine"),
  addTradeListing: (body: TradeFields) =>
    call<{ listing: OwnTradeListing }>("POST", "/api/editor/trades/mine", body),
  deleteTradeListing: (listingId: string) =>
    call<{ deleted: string }>("POST", `/api/editor/trades/mine/${enc(listingId)}/delete`),
  removeTradeListing: (listingId: string) =>
    call<{ removed: string }>("POST", `/api/editor/trades/${enc(listingId)}/remove`),
  reportTradeListing: (listingId: string, body: { reason: TradeReportReason; note: string }) =>
    call<{ reported: string }>("POST", `/api/editor/trades/${enc(listingId)}/report`, body),
  tradeReports: () =>
    call<{ listings: ReportedTrade[]; hideAt: number }>("GET", "/api/editor/trades/reports"),
  dismissTradeReports: (listingId: string) =>
    call<{ dismissed: string }>("POST", `/api/editor/trades/${enc(listingId)}/dismiss-reports`),
  topCatches: (params: { category?: string } = {}) =>
    call<{ records: TopCatch[] }>("GET", `/api/editor/records/top${query(params)}`),
  creatureCatches: (creature: string) =>
    call<CreatureCatches>("GET", `/api/editor/records/creature/${enc(creature)}`),
  myCatches: () => call<{ records: OwnCatch[] }>("GET", "/api/editor/records/mine"),
  saveCatch: (body: { creature: string; sizeCm: number; anonymous?: boolean }) =>
    call<{ record: OwnCatch; improved: boolean }>("POST", "/api/editor/records/mine", body),
  deleteCatch: (creature: string) =>
    call<{ record: null }>("POST", "/api/editor/records/mine/delete", { creature }),
  removeCatch: (recordId: string) =>
    call<{ removed: string }>("POST", `/api/editor/records/${enc(recordId)}/remove`),
  communityPosts: (params: { kind?: string; server?: string } = {}) =>
    call<{ posts: CommunityPost[]; limit: number }>("GET", `/api/editor/posts/list${query(params)}`),
  myCommunityPosts: () =>
    call<{ posts: Partial<Record<PostKind, OwnCommunityPost | null>> }>("GET", "/api/editor/posts/mine"),
  saveCommunityPost: (body: PostFields) =>
    call<{ post: OwnCommunityPost }>("POST", "/api/editor/posts/mine", body),
  deleteCommunityPost: (kind: PostKind) =>
    call<{ post: null }>("POST", "/api/editor/posts/mine/delete", { kind }),
  removeCommunityPost: (postId: string) =>
    call<{ removed: string }>("POST", `/api/editor/posts/${enc(postId)}/remove`),
  blueprints: (filters: BlueprintQuery, kind: MiniCornerKind = "blueprint") =>
    call<BlueprintPage>(
      "GET",
      `/api/editor/blueprints/list${query({ ...blueprintParams(filters), ...(kind === "outfit" ? { kind } : {}) })}`,
    ),
  studioCard: (code: string) =>
    call<{ card: { url: string; width: number; height: number } }>("GET", `/api/editor/studio-cards/${enc(code)}`),
  blueprint: (id: string) => call<{ blueprint: BlueprintDetail }>("GET", `/api/editor/blueprints/${enc(id)}`),
  blueprintPicks: () => call<{ blueprints: Blueprint[] }>("GET", "/api/editor/blueprints/picks"),
  blueprintFeed: (page: number) => call<BlueprintPage>("GET", `/api/editor/blueprints/feed${query({ page: String(page) })}`),
  blueprintSocial: () => call<SocialMe>("GET", "/api/editor/blueprints/me"),
  saveCreatorProfile: (body: Partial<CreatorProfileFields> & { handle: string; name: string; bio: string }) =>
    call<{ profile: CreatorProfile }>("POST", "/api/editor/blueprints/me", body),
  saveWearing: (pieces: readonly string[]) =>
    call<{ profile: CreatorProfile }>("POST", "/api/editor/blueprints/me/wearing", { pieces }),
  saveNeighbors: (neighbors: readonly string[]) =>
    call<{ profile: CreatorProfile }>("POST", "/api/editor/blueprints/me/neighbors", { neighbors }),
  creatorPage: (handle: string) => call<CreatorPage>("GET", `/api/editor/blueprints/creators/${enc(handle)}`),
  followCreator: (handle: string, following: boolean) =>
    call<{ following: boolean; followers: number }>("POST", `/api/editor/blueprints/creators/${enc(handle)}/follow`, {
      following,
    }),
  notifications: () => call<{ unread: number; items: SiteNotification[] }>("GET", "/api/editor/blueprints/notifications"),
  readNotifications: () => call<{ unread: number }>("POST", "/api/editor/blueprints/notifications/read"),
  myCollections: () => call<{ collections: MyCollection[]; max: number }>("GET", "/api/editor/blueprints/collections/mine"),
  collection: (id: string) => call<CollectionPage>("GET", `/api/editor/blueprints/collections/${enc(id)}`),
  createCollection: (body: { title: string; note: string; public: boolean }) =>
    call<{ collection: CollectionSummary }>("POST", "/api/editor/blueprints/collections", body),
  updateCollection: (id: string, body: { title: string; note: string; public: boolean }) =>
    call<{ collection: CollectionSummary }>("POST", `/api/editor/blueprints/collections/${enc(id)}`, body),
  deleteCollection: (id: string) =>
    call<{ deleted: string }>("POST", `/api/editor/blueprints/collections/${enc(id)}/delete`),
  collectBlueprint: (blueprintId: string, collectionId: string | null, keep: boolean) =>
    call<{ collection: string; kept: boolean }>("POST", "/api/editor/blueprints/collect", {
      blueprintId,
      ...(collectionId ? { collectionId } : {}),
      keep,
    }),
  blueprintComments: (id: string) =>
    call<{ comments: BlueprintComment[] }>("GET", `/api/editor/blueprints/${enc(id)}/comments`),
  commentOnBlueprint: (id: string, body: string, parentId: string | null) =>
    call<{ comment: BlueprintComment }>("POST", `/api/editor/blueprints/${enc(id)}/comments`, {
      body,
      ...(parentId ? { parentId } : {}),
    }),
  deleteComment: (id: string) => call<{ deleted: string }>("POST", `/api/editor/blueprints/comments/${enc(id)}/delete`),
  reportComment: (id: string) => call<{ reported: string }>("POST", `/api/editor/blueprints/comments/${enc(id)}/report`),
  scanBlueprint: (data: string, locale: string, kind: MiniCornerKind = "blueprint") =>
    call<{ screen: "list" | "scene"; pieces: { ref: string; qty: number; sure: boolean }[]; unmatched: string[] }>(
      "POST",
      "/api/editor/blueprints/scan",
      { data, locale, kind },
    ),
  importStatus: () => call<{ available: boolean }>("GET", "/api/editor/uid-import/status"),
  importAnonymousStatus: () =>
    call<{ available: boolean }>("GET", "/api/editor/uid-import/anonymous/status"),
  importPlayerAnonymous: (uid: string) =>
    call<UidPreview>("POST", "/api/editor/uid-import/anonymous/preview", { uid }),
  importPlayer: (uid: string) => call<UidPreview>("POST", "/api/editor/uid-import/preview", { uid }),
  scanLook: (pictures: string[], locale: string, signal?: AbortSignal) =>
    call<LookScan>("POST", "/api/editor/studio/scan", { pictures, locale }, {}, signal),
  scanOutcome: (id: string, outcome: "applied" | "dismissed", changed: number) =>
    call<void>("POST", "/api/editor/studio/scan/outcome", { id, outcome, changed }),
  arrangeBlueprintImages: (id: string, order: number[]) =>
    call<{ blueprint: OwnBlueprint }>("POST", `/api/editor/blueprints/${enc(id)}/images`, { order }),
  blueprintsUsing: (ref: string) =>
    call<{ blueprints: Blueprint[] }>("GET", `/api/editor/blueprints/using/${enc(ref)}`),
  myBlueprints: () => call<MyBlueprints>("GET", "/api/editor/blueprints/mine"),
  shareBlueprint: (body: BlueprintFields | OutfitFields) =>
    call<{ blueprint: OwnBlueprint }>("POST", "/api/editor/blueprints", body),
  updateBlueprint: (id: string, body: BlueprintFields | OutfitFields) =>
    call<{ blueprint: OwnBlueprint }>("POST", `/api/editor/blueprints/${enc(id)}`, body),
  blueprintImage: (id: string, data: string) =>
    call<{ blueprint: OwnBlueprint }>("POST", `/api/editor/blueprints/${enc(id)}/image`, { data }),
  likeBlueprint: (id: string, liked: boolean) =>
    call<{ likes: number; liked: boolean }>("POST", `/api/editor/blueprints/${enc(id)}/like`, { liked }),
  reportBlueprint: (id: string) =>
    call<{ reported: string }>("POST", `/api/editor/blueprints/${enc(id)}/report`),
  deleteBlueprint: (id: string) =>
    call<{ deleted: string }>("POST", `/api/editor/blueprints/${enc(id)}/delete`),
  removeBlueprint: (id: string) =>
    call<{ removed: string }>("POST", `/api/editor/blueprints/${enc(id)}/remove`),
  siteStats: () => call<SiteStats>("GET", "/api/editor/site-stats"),
  me: () => call<Me>("GET", "/api/me"),
  signOut: () => call<void>("POST", "/api/auth/logout"),
  overlayLink: (linkId: string) =>
    call<OverlayLinkState>("GET", `/api/auth/overlay/${enc(linkId)}`),
  approveOverlayLink: (linkId: string, code: string | null) =>
    call<OverlayApproval>("POST", `/api/auth/overlay/${enc(linkId)}/approve`, { code }),
  overlayTokens: () => call<{ active: number }>("GET", "/api/auth/overlay/tokens"),
  revokeOverlayTokens: () => call<void>("POST", "/api/auth/overlay/revoke-all"),
  uninstallFeedback: () => call<UninstallSummary>("GET", UNINSTALL_FEEDBACK_PATH),
  planet: () => call<PlanetProfile & { user?: string }>("GET", "/api/auth/planet"),
  savePlanet: (body: Omit<PlanetProfile, "found" | "stars"> & { dailyChanges: DailyChanges[] }, leaving = false) =>
    call<PlanetProfile & { refusedDays?: string[] }>("POST", "/api/auth/planet", body, {}, undefined, leaving),
  changeFound: (body: { add: Record<string, string>; remove: string[] }, leaving = false) =>
    call<{ found: Record<string, string> }>("POST", "/api/auth/planet/found", body, {}, undefined, leaving),
  changeStars: (
    body: {
      set: Record<string, { level: number; radiant: boolean }>;
      merge: Record<string, { level: number; radiant: boolean }>;
    },
    leaving = false,
  ) =>
    call<{ stars: NonNullable<PlanetProfile["stars"]> }>("POST", "/api/auth/planet/stars", body, {}, undefined, leaving),
  pushState: () => call<PushState>("GET", "/api/auth/push"),
  pushSubscribe: (body: PushKeys) => call<{ subscribed: boolean }>("POST", "/api/auth/push", body),
  pushUnsubscribe: (endpoint: string, topic: PushTopic) =>
    call<{ subscribed: boolean }>("POST", "/api/auth/push/remove", { endpoint, topic }),

  namingQueue: (params: { kind?: EntityKind; limit?: number; offset?: number } = {}) =>
    call<{ total: number; items: EditorEntity[] }>(
      "GET",
      `/api/editor/naming-queue${query(params)}`,
    ),
  isletMaps: () => call<IsletChoice[]>("GET", "/api/editor/islet-maps"),
  entity: (key: string) => call<EditorEntity>("GET", `/api/editor/entities/${enc(key)}`),
  history: (key: string) => call<Revision[]>("GET", `/api/editor/entities/${enc(key)}/history`),
  createEntry: (kind: EntityKind | "page", body: EditBody, facts: Record<string, unknown>) =>
    call<{ key: string; revision: Revision }>("POST", "/api/editor/entries", {
      ...body,
      kind,
      facts,
    }),
  createGuide: (body: EditBody) =>
    call<{ key: string; revision: Revision }>("POST", "/api/editor/guides", body),
  submitEdit: (key: string, body: EditBody) =>
    call<Revision>("POST", `/api/editor/entities/${enc(key)}/edits`, body),
  setVisibility: (key: string, visibility: Visibility, comment: string) =>
    call<Revision>("POST", `/api/editor/entities/${enc(key)}/visibility`, { visibility, comment }),

  myEdits: (params: { status?: RevisionStatus; limit?: number; offset?: number } = {}) =>
    call<Revision[]>("GET", `/api/editor/edits/mine${query(params)}`),
  reviewQueue: (params: { kind?: EntityKind; limit?: number; offset?: number } = {}) =>
    call<Revision[]>("GET", `/api/editor/review-queue${query(params)}`),
  approve: (revisionId: string, note?: string) =>
    call<Revision>("POST", `/api/editor/edits/${enc(revisionId)}/approve`, { note: note || null }),
  reject: (revisionId: string, note: string) =>
    call<Revision>("POST", `/api/editor/edits/${enc(revisionId)}/reject`, { note }),
  revert: (revisionId: string, comment: string) =>
    call<Revision>("POST", `/api/editor/revisions/${enc(revisionId)}/revert`, { comment }),
};

export function signInHref(next: string): string {
  return `/api/auth/login${query({ next })}`;
}

export function signInHrefAt(place: { pathname: string; search: string }): string {
  return signInHref(place.pathname + place.search);
}
