import { isLocale } from "@/i18n/locales";

const BROWSE_STATE = ["q", "sort", "view", "found"] as const;

export const ROUTE_PARAMS: Readonly<Record<string, readonly string[]>> = {
  "/search": ["q"],
  "/neighbors": [...BROWSE_STATE, "galaxy", "month"],
  "/npcs": BROWSE_STATE,
  "/gallery": [...BROWSE_STATE, "hour", "type", "class", "rarity", "season", "weather", "planet"],
  "/furniture": [...BROWSE_STATE, "set", "category", "type", "craftable"],
  "/clothing": [...BROWSE_STATE, "category"],
  "/recipes": [...BROWSE_STATE, "type", "material", "set"],
  "/starsea": [...BROWSE_STATE, "biome"],
  "/currencies": BROWSE_STATE,
  "/shops": BROWSE_STATE,
  "/starsea-call": [...BROWSE_STATE, "status"],
  "/furniture-sets": BROWSE_STATE,
  "/outfit-sets": BROWSE_STATE,
  "/items": [...BROWSE_STATE, "category"],
  "/islets": [...BROWSE_STATE, "type", "galaxy"],
  "/blueprints": ["server", "place", "style", "piece", "size", "sort", "page"],
  "/blueprints/share": ["edit"],
  "/market": ["view", "item", "share", "server", "q"],
  "/tools/outfit-studio": ["wear", "skin", "hair", "eye", "pose", "full"],
  "/tools/crafting-calculator": ["craft"],
  "/tools/profit-calculator": ["sell", "market"],
  "/tools/house-planner": ["plan"],
  "/tools/item-finder": ["q"],
  "/tools/neighbor-planner": ["skill"],
  "/tools/starsea-call-tracker": ["pool"],
  "/contribute/edit": ["entry"],
  "/contribute/history": ["entry"],
  "/overlay-link": ["link"],
  "/uninstall": ["version"],
};

export const MARKETING_PARAMS: ReadonlySet<string> = new Set([
  "gclid",
  "gbraid",
  "wbraid",
  "fbclid",
  "msclkid",
  "rdt_cid",
  "ttclid",
  "twclid",
  "ref",
]);
const MARKETING_PREFIX = "utm_";

const ROUTER_HEADERS = [
  "rsc",
  "next-router-prefetch",
  "next-router-state-tree",
  "next-router-segment-prefetch",
  "next-hmr-refresh",
];

const UNGUARDED_ROOTS = new Set([
  "api",
  "_next",
  "_vercel",
  ".well-known",
  "models",
  "card-icons",
  "sitemaps",
  "search-index",
  "item-finder-index",
]);
const FILE_NAME = /\.[A-Za-z0-9]+$/;
const GUARDED_METHODS = new Set(["GET", "HEAD"]);

const ROUTE_SETS = new Map(
  Object.entries(ROUTE_PARAMS).map(([path, keys]) => [path, new Set(keys)]),
);
const NO_PARAMS: ReadonlySet<string> = new Set();

export interface PageRequest {
  method: string;
  pathname: string;
  search: string;
  headers?: Headers;
}

export function routePath(pathname: string): string {
  const parts = pathname.split("/").filter(Boolean);
  const rest = parts.length > 0 && isLocale(parts[0]) ? parts.slice(1) : parts;
  return `/${rest.join("/")}`;
}

export function allowedParams(pathname: string): ReadonlySet<string> {
  return ROUTE_SETS.get(routePath(pathname)) ?? NO_PARAMS;
}

export function isMarketingParam(key: string): boolean {
  return MARKETING_PARAMS.has(key) || (key.startsWith(MARKETING_PREFIX) && key.length > MARKETING_PREFIX.length);
}

export function isNextInternalParam(key: string): boolean {
  return key === "_rsc" || key.startsWith("__next") || key.startsWith("_next");
}

export function isGuardedPage(method: string, pathname: string): boolean {
  if (!GUARDED_METHODS.has(method.toUpperCase())) return false;
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length > 0 && UNGUARDED_ROOTS.has(parts[0])) return false;
  return !FILE_NAME.test(parts.at(-1) ?? "");
}

function isRouterRequest(headers: Headers | undefined): boolean {
  return headers !== undefined && ROUTER_HEADERS.some((name) => headers.has(name));
}

function paramKey(part: string): string {
  const end = part.indexOf("=");
  const raw = (end < 0 ? part : part.slice(0, end)).replace(/\+/g, " ");
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function cleanSearch(pathname: string, search: string): string | null {
  const query = search.startsWith("?") ? search.slice(1) : search;
  if (!query) return null;
  const parts = query.split("&");
  const keys = parts.map(paramKey);
  if (keys.some(isNextInternalParam)) return null;
  const allowed = allowedParams(pathname);
  const kept = parts.filter((_, at) => {
    const key = keys[at];
    return key !== "" && (allowed.has(key) || isMarketingParam(key));
  });
  if (kept.length === parts.length) return null;
  return kept.length > 0 ? `?${kept.join("&")}` : "";
}

export function strayParamRedirect(request: PageRequest): string | null {
  if (!isGuardedPage(request.method, request.pathname)) return null;
  if (isRouterRequest(request.headers)) return null;
  return cleanSearch(request.pathname, request.search);
}
