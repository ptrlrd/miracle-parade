import { OUTFIT_SHARE_PATH, creatorHref, isHandle } from "@/lib/blueprints";

export const RETURN_PARAM = "from";
export const WEAR_EVENT = "mp-wear-change";

const SLUG = /^[a-z0-9][a-z0-9_-]{0,79}$/;

const FIXED = {
  account: "/account#character",
  passport: "/tools/passport#passport-card",
  profile: "/minicorner/saved",
  post: OUTFIT_SHARE_PATH,
} as const;

const BY_SLUG = {
  set: "/outfit-sets/",
  clothing: "/clothing/",
  call: "/starsea-call/",
} as const;

export type ReturnLabel = keyof typeof FIXED | keyof typeof BY_SLUG | "creator";

export interface StudioReturn {
  key: string;
  path: string;
  label: ReturnLabel;
}

export function studioReturn(raw: string | null | undefined): StudioReturn | null {
  if (!raw) return null;
  if (Object.prototype.hasOwnProperty.call(FIXED, raw)) {
    const label = raw as keyof typeof FIXED;
    return { key: raw, path: FIXED[label], label };
  }
  const at = raw.indexOf(":");
  if (at < 0) return null;
  const label = raw.slice(0, at);
  const slug = raw.slice(at + 1);
  if (label === "creator") {
    return isHandle(slug) ? { key: raw, path: creatorHref(slug), label } : null;
  }
  if (!Object.prototype.hasOwnProperty.call(BY_SLUG, label) || !SLUG.test(slug)) return null;
  return { key: raw, path: `${BY_SLUG[label as keyof typeof BY_SLUG]}${slug}`, label: label as keyof typeof BY_SLUG };
}

export function returnFromSearch(search: string): StudioReturn | null {
  return studioReturn(new URLSearchParams(search).get(RETURN_PARAM));
}

export function withReturn(href: string, key: string | null | undefined): string {
  const target = studioReturn(key);
  if (!target) return href;
  const hash = href.indexOf("#");
  const base = hash < 0 ? href : href.slice(0, hash);
  const tail = hash < 0 ? "" : href.slice(hash);
  const params = new URLSearchParams({ [RETURN_PARAM]: target.key });
  return `${base}${base.includes("?") ? "&" : "?"}${params.toString()}${tail}`;
}
