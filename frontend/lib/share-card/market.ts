import { isTrustedPictureUrl } from "./hosts";
import { withoutSymbols } from "./symbols";
import { cardPictureUrl } from "./model";
import { cardActivity, MAX_CARD_ACTIVITIES } from "./activities";
import type { Translate } from "./model";

export type MarketCardFormat = "wide" | "tall";

export interface MarketCardNeighbor {
  id: string;
  name: Record<string, string>;
  icon?: string | null;
}

export type MarketCardKind = "passport" | "minimal";

export interface MarketCardSource {
  id: string;
  kind?: MarketCardKind;
  photo?: string | null;
  name: string;
  server: string;
  starCode: string;
  savedAt: string;
  utcOffset: number;
  priceChangeHours: number[];
  uid?: string | null;
  friends?: MarketCardNeighbor[];
  favorite?: MarketCardNeighbor | null;
  activities?: string[];
  frame?: boolean;
  theme?: string | null;
  scanned?: boolean;
  crops: { id: string; name: Record<string, string>; icon?: string | null; price: number }[];
  shop: { id: string; name: Record<string, string>; icon?: string | null; price?: number | null }[];
}

export interface MarketCardFriend {
  name: string;
  icon: string | null;
}

export interface MarketCardActivity {
  name: string;
  icon: string | null;
}

export interface MarketCardModel {
  kind: MarketCardKind;
  photo: string | null;
  typedName: string;
  kicker: string;
  heading: string;
  stamp: { top: string; bottom: string };
  labels: {
    name: string;
    uid: string;
    starCode: string;
    issued: string;
    prices: string;
    friends: string;
    favorite: string;
    activities: string;
  };
  note: string;
  scanned: boolean;
  player: string;
  uid: string | null;
  starCode: string;
  issued: string;
  crops: { name: string; price: string; icon: string | null }[];
  friends: MarketCardFriend[];
  favorite: MarketCardFriend | null;
  activities: MarketCardActivity[];
  frame: boolean;
  domain: string;
}

export const MAX_CARD_CROPS = 4;
export const MAX_CARD_FRIENDS = 3;
const PLAYER_ROOM = 24;
const NEIGHBOR_ROOM = 12;
const ACTIVITY_ROOM = 20;
const UID = /^[0-9]{6,12}$/;

function shorten(text: string, room: number): string {
  const letters = [...text.trim()];
  return letters.length <= room ? letters.join("") : `${letters.slice(0, room - 1).join("")}…`;
}

function english(text: Record<string, string>, fallback: string): string {
  return text.eng || Object.values(text)[0] || fallback;
}

function friendOf(neighbor: MarketCardNeighbor): MarketCardFriend {
  return {
    name: shorten(english(neighbor.name, neighbor.id.replace(/^neighbor\./, "")), NEIGHBOR_ROOM),
    icon: cardPictureUrl(neighbor.icon ?? undefined),
  };
}

function activitiesOf(ids: string[] | undefined, t: Translate): MarketCardActivity[] {
  const known = [...new Set(ids ?? [])].flatMap((id) => cardActivity(id) ?? []);
  return known.slice(0, MAX_CARD_ACTIVITIES).map((activity) => ({
    name: shorten(t(`marketBoard.card.activities.${activity.id}`), ACTIVITY_ROOM),
    icon: activity.icon,
  }));
}

const PHOTO_URL = /^https:\/\/[^\s?#]+\.(?:jpe?g|png)$/i;

export function cardPhotoUrl(url: string | null | undefined): string | null {
  return url && PHOTO_URL.test(url) && isTrustedPictureUrl(url) ? url : null;
}

export function withoutNameSymbols(model: MarketCardModel): MarketCardModel {
  return { ...model, player: withoutSymbols(model.player), typedName: withoutSymbols(model.typedName) };
}

export function minimalCard(model: MarketCardModel): MarketCardModel {
  return { ...model, kind: "minimal", photo: null, uid: null, friends: [], favorite: null, frame: false };
}

export function withLoadedPhoto(model: MarketCardModel, loaded: (url: string) => boolean): MarketCardModel {
  if (model.kind === "minimal") return model;
  const kept = { ...model, photo: model.photo && loaded(model.photo) ? model.photo : null };
  return kept.photo || kept.favorite || kept.frame ? kept : minimalCard(kept);
}

export function marketCardModel(
  source: MarketCardSource,
  t: Translate,
  number: (value: number) => string,
): MarketCardModel {
  const saved = new Date(new Date(source.savedAt).getTime() + source.utcOffset * 3_600_000);
  const issued = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(saved);
  const uid = (source.uid ?? "").trim();
  const photo = cardPhotoUrl(source.photo);
  const favorite = source.favorite ? friendOf(source.favorite) : null;
  const frame = source.frame === true;
  const wanted = source.kind ?? (photo || favorite || frame ? "passport" : "minimal");
  const model: MarketCardModel = {
    kind: wanted === "passport" && (photo || favorite || frame) ? "passport" : "minimal",
    photo,
    typedName: shorten(source.name, PLAYER_ROOM),
    kicker: t("marketBoard.card.kicker"),
    heading: t("marketBoard.card.heading"),
    stamp: { top: t("marketBoard.card.stampTop"), bottom: t("marketBoard.card.stampBottom") },
    labels: {
      name: t("marketBoard.card.name"),
      uid: t("marketBoard.card.uid"),
      starCode: t("marketBoard.card.starCode"),
      issued: t("marketBoard.card.issued"),
      prices: t("marketBoard.card.prices"),
      friends: t("marketBoard.card.friends"),
      favorite: t("marketBoard.card.favorite"),
      activities: t("marketBoard.card.activities.label"),
    },
    note: t(source.scanned ? "marketBoard.planetScan.creditPlain" : "marketBoard.card.note"),
    scanned: source.scanned === true,
    player: shorten(source.name.trim() || t("marketBoard.card.anonymous"), PLAYER_ROOM),
    uid: UID.test(uid) ? uid : null,
    starCode: source.starCode,
    issued,
    crops: source.crops.slice(0, MAX_CARD_CROPS).map((crop) => ({
      name: english(crop.name, crop.id),
      price: number(crop.price),
      icon: cardPictureUrl(crop.icon ?? undefined),
    })),
    friends: (source.friends ?? []).slice(0, MAX_CARD_FRIENDS).map(friendOf),
    favorite,
    activities: activitiesOf(source.activities, t),
    frame,
    domain: t("marketBoard.card.domain"),
  };
  return model.kind === "minimal" ? minimalCard(model) : model;
}

export function marketCardText(model: MarketCardModel): string {
  return [
    model.kicker,
    model.heading,
    model.stamp.top,
    model.stamp.bottom,
    ...Object.values(model.labels),
    model.note,
    model.player,
    model.typedName,
    model.uid ?? "",
    model.starCode,
    model.issued,
    ...model.crops.map((crop) => crop.name + crop.price),
    ...model.friends.map((friend) => friend.name),
    model.favorite?.name ?? "",
    ...model.activities.map((activity) => activity.name),
    model.domain,
  ].join("");
}

const TALL_SUFFIX = "-tall";

export function marketCardPath(id: string, format: MarketCardFormat = "wide"): string {
  return `/og/market/${encodeURIComponent(id)}${format === "tall" ? TALL_SUFFIX : ""}.png`;
}

const CARD_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PASSPORT_TOKEN = /^[A-Za-z0-9_-]{16,40}$/;

export function passportCardPath(token: string, format: MarketCardFormat = "wide"): string {
  return `/og/passport/${encodeURIComponent(token)}${format === "tall" ? TALL_SUFFIX : ""}.png`;
}

export function readPassportCardPath(
  segments: readonly string[],
): { token: string; format: MarketCardFormat } | null {
  if (segments.length !== 2 || segments[0] !== "passport") return null;
  const last = segments[1];
  if (!last.endsWith(".png")) return null;
  const stem = last.slice(0, -4);
  const tall = stem.endsWith(TALL_SUFFIX);
  const token = tall ? stem.slice(0, -TALL_SUFFIX.length) : stem;
  return PASSPORT_TOKEN.test(token) ? { token, format: tall ? "tall" : "wide" } : null;
}

export function readMarketCardPath(
  segments: readonly string[],
): { id: string; format: MarketCardFormat } | null {
  if (segments.length !== 2 || segments[0] !== "market") return null;
  const last = segments[1];
  if (!last.endsWith(".png")) return null;
  const stem = last.slice(0, -4);
  const tall = stem.endsWith(TALL_SUFFIX);
  const id = tall ? stem.slice(0, -TALL_SUFFIX.length) : stem;
  return CARD_ID.test(id) ? { id: id.toLowerCase(), format: tall ? "tall" : "wide" } : null;
}
