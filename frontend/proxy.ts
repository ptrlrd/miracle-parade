import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { DEFAULT_LOCALE, isLocale } from "@/i18n/locales";
import { hasCommunitySection, hasEntityPage, movedEntitySlug } from "@/lib/api";
import { COMMUNITY_ROOT } from "@/lib/community";
import { ROUTE_SEGMENTS } from "@/lib/entity-links";
import { findSystem } from "@/lib/systems";
import { strayParamRedirect } from "@/lib/url-params";

const MISSING_PATH = "/not-found";

const REWRITTEN = "x-mp-rewritten";

const DETAIL_SEGMENTS = [...ROUTE_SEGMENTS, "guides", "news"] as const;
type DetailSegment = (typeof DETAIL_SEGMENTS)[number];
const NPC_DETAIL = /^\/npcs\/([^/]+)\/?$/;
const DETAIL = new RegExp(`^/(${DETAIL_SEGMENTS.join("|")})/([^/]+)/?$`);
const SYSTEM = /^\/systems\/([^/]+)\/?$/;
const COMMUNITY = new RegExp(`^${COMMUNITY_ROOT}/([^/]+)(?:/([^/]+))?/?$`);

export async function proxy(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (!req.headers.get(REWRITTEN)) {
    const cleaned = strayParamRedirect({ method: req.method, pathname, search, headers: req.headers });
    if (cleaned !== null) {
      const url = req.nextUrl.clone();
      url.search = cleaned;
      return NextResponse.redirect(url, 301);
    }
  }
  const first = pathname.split("/")[1];
  if (first === DEFAULT_LOCALE) {
    if (req.headers.get(REWRITTEN)) return NextResponse.next();
    const url = req.nextUrl.clone();
    url.pathname = pathname.slice(first.length + 1) || "/";
    return NextResponse.redirect(url, 308);
  }
  const locale = isLocale(first) ? first : DEFAULT_LOCALE;
  const path = isLocale(first) ? pathname.slice(first.length + 1) || "/" : pathname;

  const npc = NPC_DETAIL.exec(path);
  if (npc) {
    const url = req.nextUrl.clone();
    url.pathname = `${isLocale(first) ? `/${first}` : ""}/neighbors/${npc[1]}`;
    return NextResponse.redirect(url, 308);
  }

  const detail = DETAIL.exec(path);
  if (detail && !(await hasEntityPage(detail[1] as DetailSegment, safeDecode(detail[2])))) {
    const url = req.nextUrl.clone();
    const moved = await movedEntitySlug(detail[1] as DetailSegment, safeDecode(detail[2]));
    if (moved) {
      url.pathname = `${isLocale(first) ? `/${first}` : ""}/${detail[1]}/${moved}`;
      return NextResponse.redirect(url, 308);
    }
    url.pathname = `/${locale}${MISSING_PATH}`;
    return NextResponse.rewrite(url, rewritten(req));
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
      url.pathname = `/${locale}${MISSING_PATH}`;
      return NextResponse.rewrite(url, rewritten(req));
    }
  }

  const system = SYSTEM.exec(path);
  if (system && !findSystem(safeDecode(system[1]))) {
    const url = req.nextUrl.clone();
    url.pathname = `/${locale}${MISSING_PATH}`;
    return NextResponse.rewrite(url, rewritten(req));
  }

  if (isLocale(first)) return NextResponse.next();
  const url = req.nextUrl.clone();
  url.pathname = `/${DEFAULT_LOCALE}${pathname === "/" ? "" : pathname}`;
  return NextResponse.rewrite(url, rewritten(req));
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
