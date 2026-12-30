import { DEFAULT_LOCALE, HTML_LANG, type Locale } from "@/i18n/locales";
import type { DataTable } from "@/lib/data-tables";
import type { Localized } from "@/types/game-data";

export const REDEEM_GUIDE_SLUG = "redeem-codes";
export const REDEEM_TABLE = "redeem-codes";

const REDEEM_SITE: Partial<Record<Locale, string>> = { eng: "en-us", jpn: "ja-jp" };
const CODE_LINK = /redeem\?code=([A-Za-z0-9]{4,32})/g;
const CODE = /^[A-Z0-9]{4,32}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export type CodeStatus = "active" | "claimed" | "expired" | "unconfirmed";

export interface RedeemCode {
  code: string;
  reward: Localized | undefined;
  official: boolean;
  claimed: boolean;
  until: string | null;
  firstSeen: string | null;
  checked: string | null;
}

export function redeemCodes(markdown: string): string[] {
  const codes: string[] = [];
  for (const match of markdown.matchAll(CODE_LINK)) {
    const code = match[1].toUpperCase();
    if (!codes.includes(code)) codes.push(code);
  }
  return codes;
}

export function redeemUrl(code: string, locale: Locale): string {
  return `https://planet.hoyoverse.com/${REDEEM_SITE[locale] ?? REDEEM_SITE[DEFAULT_LOCALE]}/redeem?code=${encodeURIComponent(code)}`;
}

function day(value: unknown): string | null {
  return typeof value === "string" && DAY.test(value) ? value : null;
}

export function readRedeemTable(table: DataTable | null | undefined): RedeemCode[] {
  const rows = table?.sections.find((section) => section.id === "codes")?.rows ?? [];
  const codes: RedeemCode[] = [];
  for (const row of rows) {
    const code = typeof row.code === "string" ? row.code.toUpperCase() : "";
    if (!CODE.test(code) || codes.some((known) => known.code === code)) continue;
    const reward = row.reward;
    const until = typeof row.until === "string" && !Number.isNaN(Date.parse(row.until)) ? row.until : null;
    codes.push({
      code,
      reward: reward && typeof reward === "object" && !Array.isArray(reward) ? reward : undefined,
      official: row.state === "official" || day(row.verified) !== null,
      claimed: day(row.claimed) !== null,
      until,
      firstSeen: day(row.firstSeen),
      checked: day(row.checked),
    });
  }
  return codes;
}

export function codeStatus(code: RedeemCode, now: number): CodeStatus {
  if (code.until && Date.parse(code.until) < now) return "expired";
  if (code.claimed) return "claimed";
  return code.official ? "active" : "unconfirmed";
}

const ENDS_SOON_MS = 3 * 86_400_000;

export function endsSoon(until: string | null, now: number): boolean {
  const left = until ? Date.parse(until) - now : Number.NaN;
  return left >= 0 && left <= ENDS_SOON_MS;
}

export function codeEndText(until: string, lang: string, withTime: boolean, timeZone?: string): string {
  if (DAY.test(until)) return new Intl.DateTimeFormat(lang, { dateStyle: "long", timeZone: "UTC" }).format(new Date(until));
  return new Intl.DateTimeFormat(lang, {
    ...(withTime
      ? { month: "long", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" }
      : { dateStyle: "long" }),
    timeZone,
  }).format(new Date(until));
}

export function usableCodes(codes: readonly RedeemCode[], now: number): RedeemCode[] {
  const order: CodeStatus[] = ["active", "unconfirmed"];
  return codes
    .filter((code) => order.includes(codeStatus(code, now)))
    .sort((a, b) => order.indexOf(codeStatus(a, now)) - order.indexOf(codeStatus(b, now)));
}

export function startOfDay(today: string): number {
  return Date.parse(`${today}T00:00:00Z`);
}

export function homeCodes(table: DataTable | null | undefined, today: string): string[] {
  return usableCodes(readRedeemTable(table), startOfDay(today))
    .sort((a, b) => (b.firstSeen ?? "").localeCompare(a.firstSeen ?? ""))
    .map((code) => code.code);
}

export function lastChecked(codes: readonly RedeemCode[]): string | null {
  return codes.reduce<string | null>(
    (latest, code) => (code.checked && (!latest || code.checked > latest) ? code.checked : latest),
    null,
  );
}

const CHANGE_DAYS = ["firstSeen", "verified", "claimed"] as const;

export function codeListChangedAt(table: DataTable | null | undefined, today: string): string | null {
  const startOfToday = Date.parse(`${today}T00:00:00Z`);
  const rows = table?.sections.find((section) => section.id === "codes")?.rows ?? [];
  return rows.reduce<string | null>((latest, row) => {
    if (typeof row.code !== "string" || !CODE.test(row.code.toUpperCase())) return latest;
    const days = CHANGE_DAYS.flatMap((key) => day(row[key]) ?? []).filter((date) => Date.parse(date) <= startOfToday);
    const ended = typeof row.until === "string" && Date.parse(row.until) < startOfToday ? [row.until] : [];
    return [...days, ...ended].reduce(newerDate, latest);
  }, null);
}

export function newerDate(known: string | null, other: string): string {
  return known && Date.parse(known) >= Date.parse(other) ? known : other;
}

export function monthLabel(today: string, locale: Locale): string {
  return new Intl.DateTimeFormat(HTML_LANG[locale], { month: "long", year: "numeric", timeZone: "UTC" }).format(
    new Date(`${today.slice(0, 7)}-15T00:00:00Z`),
  );
}

export function monthTitle(name: string, today: string, locale: Locale): string {
  return `${name} (${monthLabel(today, locale)})`;
}

const CODE_LIST_LINE = /^\s*[-*]\s+\[[^\]]*\]\([^)]*redeem\?code=[A-Za-z0-9]{4,32}[^)]*\)\s*$/;

export function withoutCodeList(markdown: string): string {
  const sections = markdown.split(/\n(?=#{2,3}\s)/);
  return sections
    .map((section) => {
      const lines = section.split("\n");
      const listed = lines.filter((line) => CODE_LIST_LINE.test(line)).length;
      if (listed === 0) return section;
      const rest = lines.filter((line) => !CODE_LIST_LINE.test(line));
      const content = rest.filter((line) => line.trim() && !/^#{2,3}\s/.test(line));
      return content.length === 0 ? "" : rest.join("\n");
    })
    .filter(Boolean)
    .join("\n")
    .trim();
}

export interface RewardPart {
  name: string;
  amount: number | null;
}

export function rewardParts(text: string): RewardPart[] {
  return text
    .split(/,\s+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const match = part.match(/^(.*?)\s*[×x]\s*(\d[\d,]*)$/);
      return match
        ? { name: match[1].trim(), amount: Number(match[2].replace(/,/g, "")) }
        : { name: part, amount: null };
    });
}
