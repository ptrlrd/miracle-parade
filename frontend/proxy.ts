import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { DEFAULT_LOCALE, isLocale } from "@/i18n/locales";
import { isIndexedLocale, UNINDEXED_HEADER } from "@/lib/index-policy";
import { hasCommunitySection, hasEntityPage, movedEntitySlug } from "@/lib/api";
import { COMMUNITY_ROOT } from "@/lib/community";
import { inspoCardItemSlug, CRAFT_SECTION_ID } from "@/lib/inspo";
import { ROUTE_SEGMENTS, SECTION_PAGES } from "@/lib/entity-links";
import { isPageRoute } from "@/lib/route-table";
import { findSystem } from "@/lib/systems";

const MISSING_PATH = "/not-found";

const REWRITTEN = "x-mp-rewritten";

const DETAIL_SEGMENTS = [...ROUTE_SEGMENTS, "guides", "news"] as const;
type DetailSegment = (typeof DETAIL_SEGMENTS)[number];
const NPC_DETAIL = /^\/npcs\/([^/]+)\/?$/;
const DETAIL = new RegExp(`^/(${DETAIL_SEGMENTS.join("|")})/([^/]+)/?$`);
const INSPO_CARD = /^\/recipes\/([^/]+)\/?$/;
const SYSTEM = /^\/systems\/([^/]+)\/?$/;
const COMMUNITY = new RegExp(`^${COMMUNITY_ROOT}/([^/]+)(?:/([^/]+))?/?$`);

export async function proxy(req: NextRequest) {
  const response = await route(req);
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
  if (path === MISSING_PATH && req.headers.get(REWRITTEN)) return NextResponse.next();

  if (!isPageRoute(path)) return missing(req, locale);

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
      url.pathname = `${isLocale(first) ? `/${first}` : ""}/${detail[1]}/${moved}`;
      return NextResponse.redirect(url, 308);
    }
    return missing(req, locale);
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

  const system = SYSTEM.exec(path);
  if (system && !findSystem(safeDecode(system[1]))) {
    return missing(req, locale);
  }

  if (isLocale(first)) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = `/${DEFAULT_LOCALE}${pathname === "/" ? "" : pathname}`;
  return NextResponse.rewrite(url, rewritten(req));
}

async function missing(req: NextRequest, locale: string) {
  const headers = new Headers({ [REWRITTEN]: "1" });
  for (const name of ["user-agent", "accept-language", "cookie"]) {
    const value = req.headers.get(name);
    if (value) headers.set(name, value);
  }
  try {
    const page = await fetch(`http://127.0.0.1:${process.env.PORT || "3000"}/${locale}${MISSING_PATH}`, {
      headers,
      cache: "no-store",
    });
    return new NextResponse(page.body, {
      status: 404,
      headers: {
        "content-type": page.headers.get("content-type") ?? "text/html; charset=utf-8",
        "cache-control": "public, max-age=60",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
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
