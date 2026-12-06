import { SERVER_UTC_OFFSET, type GameServer } from "@/lib/daily-reset";

export const BANNER_GUIDE_SLUG = "starsea-call";

export interface Banner {
  name: string;
  contents: string;
  date: string;
  time: string;
  utcOffset: number | null;
}

const ROW = /^\|([^|\n]+)\|([^|\n]+)\|\s*(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}) (server time|UTC([+-]\d{1,2}))\s*\|\s*$/gm;

export function parseBanners(markdown: string): Banner[] {
  const banners: Banner[] = [];
  for (const match of markdown.matchAll(ROW)) {
    banners.push({
      name: match[1].trim(),
      contents: match[2].trim(),
      date: match[3],
      time: match[4],
      utcOffset: match[6] === undefined ? null : Number(match[6]),
    });
  }
  return banners;
}

export function bannerEnd(banner: Banner, server: GameServer): number {
  const offset = banner.utcOffset ?? SERVER_UTC_OFFSET[server];
  return Date.parse(`${banner.date}T${banner.time}:59Z`) - offset * 3_600_000;
}
