import { SERVER_UTC_OFFSET, type GameServer } from "@/lib/daily-reset";

export const BANNER_GUIDE_SLUG = "starsea-call";

export interface Banner {
  name: string;
  contents: string;
  date: string;
  time: string;
  utcOffset: number | null;
  href?: string;
  image?: string;
}

export interface BannerPool {
  englishName: string;
  name: string;
  href: string;
  image?: string;
}

const JOINED = / and /;

export function linkBanners(banners: Banner[], pools: BannerPool[]): Banner[] {
  const byName = new Map(pools.map((pool) => [pool.englishName, pool]));
  return banners.flatMap((banner) => {
    const whole = byName.get(banner.name);
    if (whole)
      return [
        { ...banner, name: whole.name, href: whole.href, image: whole.image },
      ];
    const parts = banner.name
      .split(JOINED)
      .map((part) => byName.get(part.trim()));
    if (parts.length < 2 || parts.some((pool) => !pool)) return [banner];
    return parts.map((pool) => ({
      ...banner,
      name: pool!.name,
      contents: "",
      href: pool!.href,
      image: pool!.image,
    }));
  });
}

const ROW =
  /^\|([^|\n]+)\|([^|\n]+)\|\s*(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}) (server time|UTC([+-]\d{1,2}))\s*\|\s*$/gm;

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
