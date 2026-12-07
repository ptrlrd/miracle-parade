import { DEFAULT_LOCALE, type Locale } from "@/i18n/locales";

export const REDEEM_GUIDE_SLUG = "redeem-codes";

const REDEEM_SITE: Partial<Record<Locale, string>> = { eng: "en-us", jpn: "ja-jp" };
const CODE_LINK = /redeem\?code=([A-Za-z0-9]{4,32})/g;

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
