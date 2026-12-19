import { picksFromIds, withStarter, type CharacterManifest, type Look } from "@/lib/character";
import { isServer, type GameServer } from "@/lib/daily-reset";
import { FRIEND_NAME_MAX, retargetStarCode, tidyText } from "@/lib/friend-card";
import {
  MAX_MARKET_GOODS,
  cropPriceFits,
  goodPriceCeiling,
  type MarketCatalog,
  type MarketDraft,
} from "@/lib/market-board";
import { PLAYER_NAME_MAX, type PlayerProfile } from "@/lib/player-profile";

export interface EnkaPreview {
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

export type ImportProblem = "notFound" | "slow" | "unavailable" | "limited" | "off" | "badUid";

export const UID_PATTERN = /^\d{6,12}$/;

export function importProblem(status: number | null): ImportProblem {
  if (status === 404) return "notFound";
  if (status === 504) return "slow";
  if (status === 429) return "limited";
  if (status === 503) return "off";
  if (status === 422) return "badUid";
  return "unavailable";
}

export function previewIsEmpty(preview: EnkaPreview): boolean {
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

export function planetFromPreview(preview: EnkaPreview, current: string, max: number): string {
  return tidyText(preview.planet).slice(0, max) || current;
}

export function playerFromPreview(
  draft: Record<keyof PlayerProfile, string>,
  preview: EnkaPreview,
): Record<keyof PlayerProfile, string> {
  const server: GameServer | "" = isServer(preview.server) ? preview.server : "";
  const name = tidyText(preview.name).slice(0, PLAYER_NAME_MAX);
  return {
    name: name || draft.name,
    uid: preview.uid,
    server: server || draft.server,
    starCode: server ? retargetStarCode(draft.starCode, server) : draft.starCode,
    neighbor: preview.neighbors[0] ?? draft.neighbor,
  };
}

export function marketFromPreview(
  draft: MarketDraft,
  preview: EnkaPreview,
  catalog: MarketCatalog,
): { draft: MarketDraft; left: number } {
  const prices = { ...draft.prices };
  let left = 0;
  for (const found of preview.market.crops) {
    const crop = catalog.crops.find((each) => each.id === found.id);
    if (crop && cropPriceFits(crop, String(found.price))) prices[crop.id] = String(found.price);
    else left += 1;
  }
  const goods = [...draft.goods];
  const goodPrices = { ...draft.goodPrices };
  for (const found of preview.market.shop) {
    const good = catalog.goods.find((each) => each.id === found.id);
    if (!good || (!goods.includes(good.id) && goods.length >= MAX_MARKET_GOODS)) {
      left += 1;
      continue;
    }
    if (!goods.includes(good.id)) goods.push(good.id);
    const fits = found.price !== null && found.price >= 1 && found.price <= goodPriceCeiling(good);
    goodPrices[good.id] = fits ? String(found.price) : (goodPrices[good.id] ?? (good.price ? String(good.price) : ""));
  }
  const server: GameServer | "" = isServer(preview.server) ? preview.server : "";
  const name = tidyText(preview.planet).slice(0, FRIEND_NAME_MAX);
  return {
    draft: {
      ...draft,
      name: name || draft.name,
      server: server || draft.server,
      starCode: server ? retargetStarCode(draft.starCode, server) : draft.starCode,
      prices,
      goods,
      goodPrices,
    },
    left: left + preview.dropped.crops + preview.dropped.shop,
  };
}

export function lookFromPreview(
  manifest: CharacterManifest,
  preview: EnkaPreview,
): { look: Look; worn: number; left: number } | null {
  const known = preview.look.pieces.filter((id) => String(id) in manifest.pieces);
  if (known.length === 0) return null;
  const pieces = picksFromIds(manifest, known);
  return {
    look: withStarter(manifest, { pieces }),
    worn: known.length,
    left: preview.look.pieces.length - known.length + preview.dropped.pieces,
  };
}
