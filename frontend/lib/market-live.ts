import type { MarketBoardData, MarketCropEntry, MarketPartner, MarketPlanet, MarketShopEntry } from "@/lib/editor-api";
import type { MarketItemView } from "@/lib/market-board";

const JUST_CHANGED_MS = 3_600_000;
export const FILLING_REFRESH_MS = 5 * 60_000;
export const RETRY_MS = 60_000;
const QUIET_READS_TO_STOP = 2;

type Ending = Pick<MarketPlanet, "source" | "until">;

const isCurrent = (until: string | null, nowMs: number) => until !== null && Date.parse(until) > nowMs;

export function currentOffers<T extends Ending>(
  offers: readonly T[],
  planets: number,
  nowMs: number,
): { offers: readonly T[]; planets: number } {
  const current = offers.filter((offer) => isCurrent(offer.until, nowMs));
  const ended = offers.length - current.length;
  if (ended === 0) return { offers, planets };
  const listGoesOn = current.some((offer) => offer.source === "partner");
  return { offers: current, planets: listGoesOn ? planets - ended : current.length };
}

function currentCrop(crop: MarketCropEntry, nowMs: number): MarketCropEntry {
  const { offers, planets } = currentOffers(crop.offers, crop.planets, nowMs);
  if (offers === crop.offers) return crop;
  const usual = offers.map((offer) => offer.price).filter((price) => price >= crop.min && price <= crop.max);
  return { ...crop, offers: [...offers], planets, best: usual.length > 0 ? Math.max(...usual) : null };
}

function currentGood(good: MarketShopEntry, partnerEnded: boolean, nowMs: number): MarketShopEntry {
  const offers = good.offers.filter((offer) => isCurrent(offer.until, nowMs));
  if (!partnerEnded) {
    const ended = good.offers.length - offers.length;
    return ended === 0 ? good : { ...good, offers, planets: good.planets - ended };
  }
  const prices = offers.flatMap((offer) => offer.price ?? []);
  return { ...good, offers, planets: offers.length, best: prices.length > 0 ? Math.min(...prices) : null };
}

function currentPartner(partner: MarketPartner, cropsEnded: boolean, shopEnded: boolean): MarketPartner {
  return {
    ...partner,
    ...(cropsEnded
      ? { cropPlanets: 0, cropsCheckedAt: null, cropsSince: partner.cropsUntil, cropsUntil: null }
      : {}),
    ...(shopEnded
      ? { shopPlanets: 0, shopCheckedAt: null, shopSince: partner.shopUntil, shopUntil: null }
      : {}),
  };
}

const planetsOf = (entries: readonly { offers: readonly { starCode: string }[] }[]) =>
  new Set(entries.flatMap((entry) => entry.offers.map((offer) => offer.starCode))).size;

export function currentBoard(data: MarketBoardData, nowMs: number): MarketBoardData {
  if (nextEnd(data, 0) > nowMs) return data;
  const { partner } = data;
  const cropsEnded = partner !== null && partner.cropsUntil !== null && !isCurrent(partner.cropsUntil, nowMs);
  const shopEnded = partner !== null && partner.shopUntil !== null && !isCurrent(partner.shopUntil, nowMs);
  const crops = data.crops.map((crop) => currentCrop(crop, nowMs)).filter((crop) => crop.offers.length > 0);
  const shop = data.shop
    .map((good) => currentGood(good, shopEnded, nowMs))
    .filter((good) => good.planets > 0);
  return {
    ...data,
    crops,
    shop,
    planets: cropsEnded ? planetsOf(crops) : data.planets,
    shopPlanets: shopEnded ? planetsOf(shop) : data.shopPlanets,
    shopItems: data.shopItems - (data.shop.length - shop.length),
    partner: partner && currentPartner(partner, cropsEnded, shopEnded),
  };
}

export function nextEnd(data: MarketBoardData, afterMs: number): number {
  const ends = [
    data.partner?.cropsUntil,
    data.partner?.shopUntil,
    ...[...data.crops, ...data.shop].flatMap((entry) => entry.offers.map((offer) => offer.until)),
  ].map((end) => Date.parse(end ?? ""));
  return ends.reduce((soonest, end) => (end > afterMs && end < soonest ? end : soonest), Infinity);
}

export function listFillingUp(
  partner: MarketPartner | null | undefined,
  view: MarketItemView,
  nowMs: number | null,
): { since: string | null } | null {
  if (!partner || nowMs === null) return null;
  const [listed, elsewhere, since] =
    view === "crops"
      ? [partner.cropPlanets, partner.shopPlanets, partner.cropsSince]
      : [partner.shopPlanets, partner.cropPlanets, partner.shopSince];
  const justChanged = since !== null && nowMs - Date.parse(since) < JUST_CHANGED_MS;
  return justChanged || listed < elsewhere / 2 ? { since } : null;
}

export function quietReadsAfter(
  before: { data: MarketBoardData; quietReads: number } | null,
  data: MarketBoardData,
): number {
  const [held, read] = [before?.data.partner, data.partner];
  if (!before || !held || !read || before.data.server !== data.server) return 0;
  const startedOver = read.cropsSince !== held.cropsSince || read.shopSince !== held.shopSince;
  const grew = read.cropPlanets > held.cropPlanets || read.shopPlanets > held.shopPlanets;
  return startedOver || grew ? 0 : before.quietReads + 1;
}

export function refreshAfter(
  board: { data: MarketBoardData; failed: boolean; quietReads: number },
  nowMs: number,
): number {
  if (board.failed) return RETRY_MS;
  const { data } = board;
  const waitsForFirstScans = data.partner?.cropPlanets === 0;
  const stillGrows = waitsForFirstScans || board.quietReads < QUIET_READS_TO_STOP;
  const filling =
    stillGrows &&
    (listFillingUp(data.partner, "crops", nowMs) || listFillingUp(data.partner, "goods", nowMs));
  const ends = Math.max(0, nextEnd(data, Date.parse(data.now)) - nowMs);
  return filling ? Math.min(ends, FILLING_REFRESH_MS) : ends;
}
