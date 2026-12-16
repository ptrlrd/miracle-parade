import { cardPictureUrl } from "./model";
import type { Translate } from "./model";

export interface MarketCardSource {
  id: string;
  name: string;
  server: string;
  starCode: string;
  savedAt: string;
  utcOffset: number;
  priceChangeHours: number[];
  crops: { id: string; name: Record<string, string>; icon?: string | null; price: number }[];
  shop: { id: string; name: Record<string, string>; icon?: string | null; price?: number | null }[];
}

export interface MarketCardModel {
  header: string;
  labels: { player: string; server: string; starCode: string; stamps: string; goods: string };
  player: string;
  server: string;
  starCode: string;
  crops: { name: string; price: string; icon: string | null }[];
  goods: { name: string; price: string | null }[];
  issued: string;
  changes: string;
  domain: string;
}

export const MAX_CARD_GOODS = 6;
export const MAX_CARD_CROPS = 3;
const PLAYER_ROOM = 28;
const GOOD_ROOM = 22;

function shorten(text: string, room: number): string {
  const letters = [...text.trim()];
  return letters.length <= room ? letters.join("") : `${letters.slice(0, room - 1).join("")}…`;
}

function english(text: Record<string, string>, fallback: string): string {
  return text.eng || Object.values(text)[0] || fallback;
}

function hour(value: number): string {
  return `${String(value).padStart(2, "0")}:00`;
}

export function marketCardModel(
  source: MarketCardSource,
  t: Translate,
  serverName: (server: string) => string,
  number: (value: number) => string,
): MarketCardModel {
  const saved = new Date(new Date(source.savedAt).getTime() + source.utcOffset * 3_600_000);
  const issued = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(saved);
  return {
    header: t("marketBoard.card.header"),
    labels: {
      player: t("marketBoard.card.player"),
      server: t("marketBoard.card.server"),
      starCode: t("marketBoard.card.starCode"),
      stamps: t("marketBoard.card.stamps"),
      goods: t("marketBoard.card.goods"),
    },
    player: shorten(source.name || t("marketBoard.card.anonymous"), PLAYER_ROOM),
    server: serverName(source.server),
    starCode: source.starCode,
    crops: source.crops.slice(0, MAX_CARD_CROPS).map((crop) => ({
      name: english(crop.name, crop.id),
      price: number(crop.price),
      icon: cardPictureUrl(crop.icon ?? undefined),
    })),
    goods: source.shop.slice(0, MAX_CARD_GOODS).map((good) => ({
      name: shorten(english(good.name, good.id), GOOD_ROOM),
      price: typeof good.price === "number" ? number(good.price) : null,
    })),
    issued: t("marketBoard.card.issued", { date: issued }),
    changes: t("marketBoard.card.changes", {
      hours: source.priceChangeHours.map(hour).join(" / "),
    }),
    domain: t("marketBoard.card.domain"),
  };
}

export function marketCardText(model: MarketCardModel): string {
  return [
    model.header,
    ...Object.values(model.labels),
    model.player,
    model.server,
    model.starCode,
    ...model.crops.map((crop) => crop.name + crop.price),
    ...model.goods.map((good) => good.name + (good.price ?? "")),
    model.issued,
    model.changes,
    model.domain,
  ].join("");
}

export function marketCardPath(id: string): string {
  return `/og/market/${encodeURIComponent(id)}.png`;
}

const CARD_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function readMarketCardPath(segments: readonly string[]): string | null {
  if (segments.length !== 2 || segments[0] !== "market") return null;
  const last = segments[1];
  if (!last.endsWith(".png")) return null;
  const id = last.slice(0, -4);
  return CARD_ID.test(id) ? id.toLowerCase() : null;
}
