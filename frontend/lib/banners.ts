import { SERVER_UTC_OFFSET, type GameServer } from "@/lib/daily-reset";
import type { BannerSchedule } from "@/types/game-data";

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
  schedule?: BannerSchedule;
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

export function officialBanner(pool: BannerPool): Banner | null {
  const end = pool.schedule?.end;
  if (!end || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(end)) return null;
  return {
    name: pool.name,
    contents: "",
    date: end.slice(0, 10),
    time: end.slice(11, 16),
    utcOffset:
      pool.schedule?.timeBasis === "offset" ? (pool.schedule.utcOffset ?? null) : null,
    href: pool.href,
    image: pool.image,
  };
}

export function withOfficialDates(guide: Banner[], pools: BannerPool[]): Banner[] {
  const official = pools.flatMap((pool) => officialBanner(pool) ?? []);
  const dated = new Set(official.map((banner) => banner.href));
  return [
    ...official,
    ...guide.filter((banner) => !banner.href || !dated.has(banner.href)),
  ];
}

export interface ScheduleEnd {
  date: Date;
  time: string;
  utcOffset: string | null;
}

export function scheduleEnd(schedule: BannerSchedule): ScheduleEnd | null {
  const found = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(schedule.end);
  if (!found) return null;
  const [, year, month, day, hour, minute] = found;
  const offset = schedule.timeBasis === "offset" ? schedule.utcOffset : null;
  return {
    date: new Date(Date.UTC(Number(year), Number(month) - 1, Number(day))),
    time: `${hour}:${minute}`,
    utcOffset: offset === null ? null : `${offset >= 0 ? "+" : "-"}${Math.abs(offset)}`,
  };
}
