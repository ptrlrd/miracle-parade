import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { DEFAULT_LOCALE, isLocale } from "@/i18n/locales";
import { isIndexedLocale, UNINDEXED_HEADER } from "@/lib/index-policy";
import { backendReachable, getNameLookup, hasBlueprintPage, hasCollectionPage, hasCreatorPage, hasCommunitySection, hasEntityPage, movedEntitySlug } from "@/lib/api";
import { COMMUNITY_ROOT } from "@/lib/community";
import { inspoCardItemSlug, CRAFT_SECTION_ID } from "@/lib/inspo";
import { entityPath, ROUTE_SEGMENTS, SECTION_PAGES } from "@/lib/entity-links";
import { PAGE_ROUTES, isPageRoute } from "@/lib/route-table";
import { remembered } from "@/lib/reachability";
import { findSystem } from "@/lib/systems";
import { guessTarget, MAX_GUESS_PATH, SHOWN_SUGGESTIONS, SIMILAR_HEADER, suggestionsFor } from "@/lib/name-lookup";
import type { Locale } from "@/i18n/locales";
import type { NameLookup } from "@/lib/name-lookup";

const MISSING_PATH = "/not-found";
const SIMILAR_PATH = "/not-found/similar";
const UNAVAILABLE_PATH = "/unavailable";

const REWRITTEN = "x-mp-rewritten";

const DETAIL_SEGMENTS = [...ROUTE_SEGMENTS, "guides", "news"] as const;
type DetailSegment = (typeof DETAIL_SEGMENTS)[number];
const NPC_DETAIL = /^\/npcs\/([^/]+)\/?$/;
const DETAIL = new RegExp(`^/(${DETAIL_SEGMENTS.join("|")})/([^/]+)/?$`);
const INSPO_CARD = /^\/recipes\/([^/]+)\/?$/;
const MINICORNER_POST = /^\/minicorner\/([^/]+)\/?$/;
const MINICORNER_PAGES: ReadonlySet<string> = new Set(
  PAGE_ROUTES.flatMap((route) => /^\/minicorner\/([^/[]+)$/.exec(route)?.[1] ?? []),
);
const SELF_FETCH_MS = 1500;
const INDEX_FOR_HOME = "neighbors";
const LISTING = new RegExp(`^/(${ROUTE_SEGMENTS.join("|")})(?:/page/\\d+)?/?$`);
const MINICORNER_COLLECTION = /^\/minicorner\/collections\/([^/]+)\/?$/;
const MINICORNER_CREATOR = /^\/minicorner\/creators\/([^/]+)\/?$/;
const SESSION_COOKIE = "mp_session";
const SYSTEM = /^\/systems\/([^/]+)\/?$/;
const COMMUNITY = new RegExp(`^${COMMUNITY_ROOT}/([^/]+)(?:/([^/]+))?/?$`);

export async function proxy(req: NextRequest) {
  const response = await route(req).catch(() => unavailable(req));
  const first = req.nextUrl.pathname.split("/")[1];
  if (isLocale(first) && !isIndexedLocale(first)) response.headers.set("x-robots-tag", UNINDEXED_HEADER);
  return response;
}

async function route(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const first = pathname.split("/")[1];
  if (first === DEFAULT_LOCALE) {
    if (req.headers.get(REWRITTEN)) return NextResponse.next();
    const url = req.nextUrl.clone();
    url.pathname = pathname.slice(first.length + 1) || "/";
    return NextResponse.redirect(url, 308);
  }
  const locale = isLocale(first) ? first : DEFAULT_LOCALE;
  const path = isLocale(first) ? pathname.slice(first.length + 1) || "/" : pathname;
  if ((path === MISSING_PATH || path === SIMILAR_PATH || path === UNAVAILABLE_PATH) && req.headers.get(REWRITTEN)) return NextResponse.next();

  if (!isPageRoute(path)) return guessedOrMissing(req, first, locale, path);

  const listing = path === "/" ? INDEX_FOR_HOME : LISTING.exec(path)?.[1];
  if (listing && !req.headers.get(REWRITTEN)) {
    const held = await listingWhileDown(req, locale, listing);
    if (held) return held;
  }

  const npc = NPC_DETAIL.exec(path);
  if (npc) {
    const url = req.nextUrl.clone();
    url.pathname = `${isLocale(first) ? `/${first}` : ""}/neighbors/${npc[1]}`;
    return NextResponse.redirect(url, 308);
  }

  const inspo = INSPO_CARD.exec(path);
  if (inspo) {
    const card = safeDecode(inspo[1]);
    const item = inspoCardItemSlug(card);
    if (item && (await hasEntityPage("recipes", card)) && (await hasEntityPage("furniture", item))) {
      const url = req.nextUrl.clone();
      url.pathname = `${isLocale(first) ? `/${first}` : ""}/furniture/${encodeURIComponent(item)}`;
      url.hash = CRAFT_SECTION_ID;
      return NextResponse.redirect(url, 308);
    }
  }

  const detail = SECTION_PAGES.has(path.replace(/\/$/, "")) ? null : DETAIL.exec(path);
  if (detail && !(await hasEntityPage(detail[1] as DetailSegment, safeDecode(detail[2])))) {
    const url = req.nextUrl.clone();
    const moved = await movedEntitySlug(detail[1] as DetailSegment, safeDecode(detail[2]));
    if (moved) {
      const target = detail[1] === "guides" ? entityPath({ kind: "guide", slug: moved }) : `/${detail[1]}/${moved}`;
      url.pathname = `${isLocale(first) ? `/${first}` : ""}${target}`;
      return NextResponse.redirect(url, 308);
    }
    return guessedOrMissing(req, first, locale, path);
  }

  const community = COMMUNITY.exec(path);
  if (community) {
    const section = safeDecode(community[1]);
    const indexed = community[2] ? `${section}/${safeDecode(community[2])}` : null;
    const known = indexed ? await hasEntityPage("wiki", indexed) : await hasCommunitySection(section);
    if (!known) {
      const url = req.nextUrl.clone();
      const moved = indexed ? await movedEntitySlug("wiki", indexed) : null;
      if (moved) {
        url.pathname = `${isLocale(first) ? `/${first}` : ""}${COMMUNITY_ROOT}/${moved}`;
        return NextResponse.redirect(url, 308);
      }
      return missing(req, locale);
    }
  }

  const post = MINICORNER_POST.exec(path);
  if (post && !MINICORNER_PAGES.has(post[1]) && !(await hasBlueprintPage(safeDecode(post[1])))) {
    return missing(req, locale);
  }

  const collection = MINICORNER_COLLECTION.exec(path);
  if (collection && !req.cookies.has(SESSION_COOKIE) && !(await hasCollectionPage(safeDecode(collection[1])))) {
    return missing(req, locale);
  }

  const creator = MINICORNER_CREATOR.exec(path);
  if (creator && !(await hasCreatorPage(safeDecode(creator[1])))) {
    return missing(req, locale);
  }

  const system = SYSTEM.exec(path);
  if (system && !findSystem(safeDecode(system[1]))) {
    return guessedOrMissing(req, first, locale, path);
  }

  if (isLocale(first)) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = `/${DEFAULT_LOCALE}${pathname === "/" ? "" : pathname}`;
  return NextResponse.rewrite(url, rewritten(req));
}

async function listingWhileDown(req: NextRequest, locale: string, segment: string) {
  if (await remembered(backendReachable)) return null;
  const headers = new Headers({ [REWRITTEN]: "1" });
  try {
    const index = await fetch(`http://127.0.0.1:${process.env.PORT || "3000"}/browse-index/${segment}.${locale}.json`, {
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(SELF_FETCH_MS),
    });
    return index.status === 503 ? unavailable(req) : null;
  } catch {
    return null;
  }
}

async function guessedOrMissing(req: NextRequest, first: string, locale: string, path: string) {
  const lookup = path.length <= MAX_GUESS_PATH ? await getNameLookup() : null;
  const target = lookup ? guessTarget(lookup, path) : null;
  if (target && (await hasEntityPage(target.segment as DetailSegment, target.slug))) {
    const url = req.nextUrl.clone();
    const [pathname, hash] = target.href.split("#");
    url.pathname = `${isLocale(first) ? `/${first}` : ""}${pathname.split("/").map(encodeURIComponent).join("/")}`;
    url.hash = hash ?? "";
    return NextResponse.redirect(url, 308);
  }
  const similar = lookup ? await existingSuggestions(lookup, path, locale as Locale) : [];
  if (similar.length === 0) return missing(req, locale);
  const header = similar.map((hit) => `${hit.segment}/${encodeURIComponent(hit.slug)}`).join(",");
  return designedPage(req, locale, SIMILAR_PATH, 404, "Not found", "public, max-age=60", { [SIMILAR_HEADER]: header });
}

async function existingSuggestions(lookup: NameLookup, path: string, locale: Locale) {
  const found = suggestionsFor(lookup, path, locale, SHOWN_SUGGESTIONS * 2);
  const live: typeof found = [];
  for (const hit of found) {
    if (live.length === SHOWN_SUGGESTIONS) break;
    if (await hasEntityPage(hit.segment as DetailSegment, hit.slug)) live.push(hit);
  }
  return live;
}

function missing(req: NextRequest, locale: string) {
  return designedPage(req, locale, MISSING_PATH, 404, "Not found", "public, max-age=60");
}

function unavailable(req: NextRequest) {
  const first = req.nextUrl.pathname.split("/")[1];
  const locale = isLocale(first) ? first : DEFAULT_LOCALE;
  return designedPage(req, locale, UNAVAILABLE_PATH, 503, "Service unavailable", "no-store");
}

async function designedPage(
  req: NextRequest,
  locale: string,
  path: string,
  status: number,
  plain: string,
  cacheControl: string,
  extra: Record<string, string> = {},
) {
  const headers = new Headers({ [REWRITTEN]: "1", ...extra });
  for (const name of ["user-agent", "accept-language", "cookie"]) {
    const value = req.headers.get(name);
    if (value) headers.set(name, value);
  }
  try {
    const page = await fetch(`http://127.0.0.1:${process.env.PORT || "3000"}/${locale}${path}`, {
      headers,
      cache: "no-store",
    });
    return new NextResponse(page.body, {
      status,
      headers: {
        "content-type": page.headers.get("content-type") ?? "text/html; charset=utf-8",
        "cache-control": cacheControl,
      },
    });
  } catch {
    return new NextResponse(plain, { status, headers: { "content-type": "text/plain; charset=utf-8" } });
  }
}

function rewritten(req: NextRequest) {
  const headers = new Headers(req.headers);
  headers.set(REWRITTEN, "1");
  return { request: { headers } };
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export const config = {
  matcher: [
    "/((?!api/|_next/|_vercel/|\.well-known/|.*\.(?:ico|png|jpe?g|gif|webp|avif|svg|css|js|map|txt|xml|json|woff2?|ttf|webmanifest|glb)$).*)",
  ],
};
