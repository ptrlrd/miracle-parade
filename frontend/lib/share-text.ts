import { DEFAULT_LOCALE, type Locale } from "@/i18n/locales";
import { STUDIO_PATH } from "./character";
import { SITE_URL } from "./site";

export type ShareChannel = "x" | "facebook" | "reddit" | "bluesky";
export const SHARE_CHANNELS: readonly ShareChannel[] = ["x", "facebook", "reddit", "bluesky"];

export function studioUrl(locale: Locale, search: string): string {
  const prefix = locale === DEFAULT_LOCALE ? "" : `/${locale}`;
  return `${SITE_URL}${prefix}${STUDIO_PATH}${search}`;
}

function withUrl(text: string, url: string): string {
  const trimmed = text.trim();
  if (!trimmed) return url;
  return trimmed.includes(url) ? trimmed : `${trimmed} ${url}`;
}

export function shareLinks({
  url,
  text,
  title,
}: {
  url: string;
  text: string;
  title: string;
}): Record<ShareChannel, string> {
  const post = withUrl(text, url);
  const query = (params: Record<string, string>) => new URLSearchParams(params).toString();
  return {
    x: `https://x.com/intent/post?${query({ text: post })}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?${query({ u: url })}`,
    reddit: `https://www.reddit.com/submit?${query({ url, title: title.trim() || url })}`,
    bluesky: `https://bsky.app/intent/compose?${query({ text: post })}`,
  };
}

export function fileSlug(title: string, fallback = "outfit"): string {
  const slug = title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");
  return slug || fallback;
}

export function pagePost({ title, url, text }: { title: string; url: string; text: string }): {
  text: string;
  x: string;
} {
  const body = text.trim() || title.trim();
  return { text: body, x: shareLinks({ url, text: body, title }).x };
}
