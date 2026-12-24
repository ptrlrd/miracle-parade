import {
  LOOK_COLORS,
  knownPicks,
  picksFromIds,
  withStarter,
  type CharacterManifest,
  type Look,
} from "@/lib/character";
import { isServer, type GameServer } from "@/lib/daily-reset";
import { FRIEND_NAME_MAX, starCodeServer, tidyText } from "@/lib/friend-card";
import {
  MAX_MARKET_GOODS,
  cropPriceFits,
  goodPriceCeiling,
  type MarketCatalog,
  type MarketDraft,
} from "@/lib/market-board";
import { PLAYER_NAME_MAX, type PlayerProfile } from "@/lib/player-profile";
import { NEIGHBORS_MAX } from "@/lib/profile-details";

export const PLANET_NAME_LIMIT = 40;

export type ImportField = "name" | "planet" | "server" | "neighbors" | "prices" | "look";

export type LeftKind = "pieces" | "neighbors" | "crops" | "shop";
export type LeftBy = Partial<Record<LeftKind, number>>;

export const LEFT_KINDS: readonly LeftKind[] = ["pieces", "neighbors", "crops", "shop"];

export interface ImportOutcome {
  left: number;
  leftBy?: LeftBy;
  listing?: { name: string; server: GameServer | "" };
  filled: ImportField[];
  missing: ImportField[];
  overlap?: number;
  lookUnread?: boolean;
  market?: "closed" | "empty" | null;
  undo?: () => void;
  card?: "updated" | "failed";
}

export interface UidPreview {
  uid: string;
  server: string | null;
  name: string;
  planet: string;
  neighbors: string[];
  look: { pieces: number[] };
  market: {
    open: boolean;
    crops: { id: string; price: number }[];
    shop: { id: string; price: number | null }[];
  };
  dropped: { pieces: number; neighbors: number; crops: number; shop: number };
}

export type ImportProblem =
  | "notFound"
  | "slow"
  | "unavailable"
  | "limited"
  | "limitedMinute"
  | "limitedMinutes"
  | "limitedDay"
  | "off"
  | "badUid";

const ABOUT_A_MINUTE_SECONDS = 90;
const WITHIN_THE_HOUR_SECONDS = 3600;

export function importWait(retryAfter: number | null | undefined): { problem: ImportProblem; minutes: number } {
  if (typeof retryAfter !== "number" || !Number.isFinite(retryAfter) || retryAfter <= 0) {
    return { problem: "limited", minutes: 0 };
  }
  if (retryAfter <= ABOUT_A_MINUTE_SECONDS) return { problem: "limitedMinute", minutes: 1 };
  if (retryAfter <= WITHIN_THE_HOUR_SECONDS) {
    return { problem: "limitedMinutes", minutes: Math.ceil(retryAfter / 60) };
  }
  return { problem: "limitedDay", minutes: 0 };
}

export const UID_PATTERN = /^[0-9]{6,12}$/;

export function cleanUid(typed: string): string {
  return typed.normalize("NFKC").replace(/[\s\u2010-\u2015-]+/g, "");
}

export function starCodeConflict(code: string, server: string | null): GameServer | null {
  const own = starCodeServer(code);
  return own && isServer(server) && own !== server ? server : null;
}

export function starCodeShownServer(code: string, server: string): string {
  return (starCodeConflict(code, server) && starCodeServer(code)) || server;
}

export function foundFields(preview: UidPreview): ImportField[] {
  const found: ImportField[] = [];
  if (tidyText(preview.name)) found.push("name");
  if (tidyText(preview.planet)) found.push("planet");
  if (isServer(preview.server)) found.push("server");
  if (preview.neighbors.length > 0) found.push("neighbors");
  if (preview.market.crops.length > 0 || preview.market.shop.length > 0) found.push("prices");
  if (preview.look.pieces.length > 0) found.push("look");
  return found;
}

export function importOutcome(
  preview: UidPreview,
  uses: readonly ImportField[],
  extra: {
    left: number;
    leftBy?: LeftBy;
    listing?: { name: string; server: GameServer | "" };
    overlap?: number;
    lookUnread?: boolean;
    market?: "closed" | "empty" | null;
    undo?: () => void;
    card?: "updated" | "failed";
  },
): ImportOutcome {
  const found = foundFields(preview);
  return {
    ...extra,
    filled: uses.filter((field) => found.includes(field)),
    missing: uses.filter((field) => !found.includes(field)),
  };
}

export function friendsFromPreview(preview: UidPreview): string[] {
  return preview.neighbors.slice(0, NEIGHBORS_MAX);
}

export function importProblem(status: number | null, retryAfter?: number | null): ImportProblem {
  if (status === 404) return "notFound";
  if (status === 504) return "slow";
  if (status === 429) return importWait(retryAfter).problem;
  if (status === 503) return "off";
  if (status === 422) return "badUid";
  return "unavailable";
}

export function previewIsEmpty(preview: UidPreview): boolean {
  return (
    !preview.name &&
    !preview.planet &&
    !preview.server &&
    preview.neighbors.length === 0 &&
    preview.look.pieces.length === 0 &&
    preview.market.crops.length === 0 &&
    preview.market.shop.length === 0
  );
}

export function planetFromPreview(preview: UidPreview, current: string, max: number): string {
  return tidyText(preview.planet).slice(0, max) || current;
}

export function playerFromPreview(
  draft: Record<keyof PlayerProfile, string>,
  preview: UidPreview,
): Record<keyof PlayerProfile, string> {
  const server: GameServer | "" = isServer(preview.server) ? preview.server : "";
  const name = tidyText(preview.name).slice(0, PLAYER_NAME_MAX);
  return {
    name: name || draft.name,
    uid: preview.uid,
    server: server || draft.server,
    starCode: draft.starCode,
    neighbor: preview.neighbors[0] ?? draft.neighbor,
  };
}

export function marketFromPreview(
  draft: MarketDraft,
  preview: UidPreview,
  catalog: MarketCatalog,
): { draft: MarketDraft; left: number; leftBy: LeftBy; planet: string; codeServer: GameServer | null } {
  const prices = { ...draft.prices };
  let cropsLeft = 0;
  let shopLeft = 0;
  for (const found of preview.market.crops) {
    const crop = catalog.crops.find((each) => each.id === found.id);
    if (crop && cropPriceFits(crop, String(found.price))) prices[crop.id] = String(found.price);
    else cropsLeft += 1;
  }
  const goods = [...draft.goods];
  const goodPrices = { ...draft.goodPrices };
  for (const found of preview.market.shop) {
    const good = catalog.goods.find((each) => each.id === found.id);
    if (!good || (!goods.includes(good.id) && goods.length >= MAX_MARKET_GOODS)) {
      shopLeft += 1;
      continue;
    }
    if (!goods.includes(good.id)) goods.push(good.id);
    const fits = found.price !== null && found.price >= 1 && found.price <= goodPriceCeiling(good);
    goodPrices[good.id] = fits ? String(found.price) : (goodPrices[good.id] ?? (good.price ? String(good.price) : ""));
  }
  const server: GameServer | "" = isServer(preview.server) ? preview.server : "";
  const name = tidyText(preview.name).slice(0, FRIEND_NAME_MAX);
  return {
    planet: tidyText(preview.planet).slice(0, PLANET_NAME_LIMIT),
    draft: {
      ...draft,
      name: name || draft.name,
      server: server || draft.server,
      starCode: draft.starCode,
      prices,
      goods,
      goodPrices,
    },
    codeServer: starCodeConflict(draft.starCode, server),
    left: cropsLeft + shopLeft + preview.dropped.crops + preview.dropped.shop,
    leftBy: {
      crops: cropsLeft + preview.dropped.crops,
      shop: shopLeft + preview.dropped.shop,
    },
  };
}

export function lookFromPreview(
  manifest: CharacterManifest,
  preview: UidPreview,
): { look: Look; worn: number; left: number; overlap: number } | null {
  const known = preview.look.pieces.filter((id) => String(id) in manifest.pieces);
  if (known.length === 0) return null;
  const pieces = picksFromIds(manifest, known);
  const look = withStarter(manifest, { pieces });
  const shown = Object.values(knownPicks(manifest, look.pieces)).filter(
    (id) => !manifest.slots.find((slot) => slot.id === manifest.pieces[String(id)]?.slot)?.bodyLook,
  );
  const kept = new Set(Object.values(knownPicks(manifest, pieces)));
  const clashed = [...new Set(known)].filter(
    (id) =>
      !kept.has(id) &&
      !manifest.slots.find((slot) => slot.id === manifest.pieces[String(id)]?.slot)?.bodyLook,
  );
  return {
    look,
    worn: shown.length,
    left: preview.look.pieces.length - known.length + preview.dropped.pieces,
    overlap: clashed.length,
  };
}

export interface SavedLook {
  look: Look;
  worn: number;
  left: number;
  overlap: number;
  replaced: boolean;
}

export function savedLookFromPreview(
  manifest: CharacterManifest,
  preview: UidPreview,
  current: Look | null,
): SavedLook | null {
  const found = lookFromPreview(manifest, preview);
  if (!found) return null;
  const look: Look = { ...found.look };
  for (const key of LOOK_COLORS) {
    const kept = current?.[key];
    if (kept) look[key] = kept;
  }
  const before = Object.entries(current?.pieces ?? {});
  const now = look.pieces;
  const replaced =
    before.length > 0 &&
    (before.length !== Object.keys(now).length || before.some(([slot, id]) => now[slot] !== id));
  return { look, worn: found.worn, left: found.left, overlap: found.overlap, replaced };
}
