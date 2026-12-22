import type { SiteFormatter } from "@/i18n/format";

export const PACIFIC_ZONE = "America/Los_Angeles";

const DAY = { dateStyle: "long", timeZone: PACIFIC_ZONE } as const;
const MOMENT = {
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZoneName: "short",
  timeZone: PACIFIC_ZONE,
} as const;

export function pacificDay(format: SiteFormatter, instant: string): string {
  return format.dateTime(new Date(instant), DAY);
}

export function pacificMoment(format: SiteFormatter, instant: string): string {
  return format.dateTime(new Date(instant), MOMENT);
}

export function pacificRange(format: SiteFormatter, start: string, end?: string): string {
  if (!end) return pacificMoment(format, start);
  return `${pacificMoment(format, start)} - ${pacificMoment(format, end)}`;
}

export function pacificIsoDay(instant: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: PACIFIC_ZONE,
  }).format(new Date(instant));
}
