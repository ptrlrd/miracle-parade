import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { serializeState } from "@/app/components/browse/state";
import type { BrowseConfig, BrowseState } from "@/app/components/browse/types";
import { LOCALES } from "@/i18n/locales";
import { BLUEPRINTS_PATH, blueprintSearch, SHARE_PATH } from "@/lib/blueprints";
import { DIRECTORIES } from "@/lib/browse-config";
import { STUDIO_PATH, studioSearch } from "@/lib/character";
import { CRAFT_PARAM } from "@/lib/crafting";
import { ROUTE_SEGMENTS } from "@/lib/entity-links";
import { PLAN_PARAM } from "@/lib/house-plan";
import { MARKET_PATH, marketItemHref, marketSearchHref, writeMarketAddress } from "@/lib/market-board";
import { MARKET_PARAM, SALE_PARAM } from "@/lib/profit";
import { writePoolChoice } from "@/lib/starsea-call";
import {
  allowedParams,
  cleanSearch,
  isGuardedPage,
  routePath,
  ROUTE_PARAMS,
  strayParamRedirect,
} from "@/lib/url-params";

const PAGES = join(__dirname, "..", "app", "[locale]");

function keysOf(search: string): string[] {
  return [...new URLSearchParams(search).keys()];
}

function expectAllowed(path: string, search: string) {
  const keys = keysOf(search);
  expect(keys.length).toBeGreaterThan(0);
  for (const key of keys) expect(allowedParams(path).has(key), `${key} on ${path}`).toBe(true);
  expect(cleanSearch(path, search)).toBeNull();
}

describe("cleanSearch", () => {
  it("drops unknown params and keeps known ones in order", () => {
    expect(cleanSearch("/gallery", "?foo=1&type=fish&bar=2&class=rice")).toBe("?type=fish&class=rice");
  });

  it("drops every param from a page that takes none", () => {
    expect(cleanSearch("/gallery/starlit-koi", "?type=fish")).toBe("");
    expect(cleanSearch("/", "?page=2")).toBe("");
    expect(cleanSearch("/guides/redeem-codes", "?q=x&utm_source=discord")).toBe("?utm_source=discord");
  });

  it("returns null when nothing changes", () => {
    expect(cleanSearch("/gallery", "")).toBeNull();
    expect(cleanSearch("/gallery", "?")).toBeNull();
    expect(cleanSearch("/gallery", "?type=fish&type=crop")).toBeNull();
    expect(cleanSearch("/search", "?q=koi")).toBeNull();
  });

  it("is a no-op on its own output", () => {
    const once = cleanSearch("/market", "?junk=1&server=tw&&q=koi&=x&x=");
    expect(once).toBe("?server=tw&q=koi");
    expect(cleanSearch("/market", once!)).toBeNull();
  });

  it("keeps per-route params only on their route", () => {
    expect(cleanSearch("/tools/outfit-studio", "?wear=1-2&skin=3&hair=4&eye=5&pose=wave&full=1")).toBeNull();
    expect(cleanSearch("/gallery", "?wear=1-2")).toBe("");
    expect(cleanSearch("/tools/item-finder", "?q=koi&type=fish")).toBe("?q=koi");
    expect(cleanSearch("/blueprints", "?page=3&sort=new")).toBeNull();
    expect(cleanSearch("/neighbors", "?page=3&galaxy=a")).toBe("?galaxy=a");
  });

  it("matches locale-prefixed paths and trailing slashes", () => {
    for (const locale of LOCALES) {
      expect(cleanSearch(`/${locale}/gallery`, "?type=fish&junk=1")).toBe("?type=fish");
    }
    expect(cleanSearch("/gallery/", "?type=fish")).toBeNull();
    expect(cleanSearch("/jpn/tools/outfit-studio/", "?wear=9&x=1")).toBe("?wear=9");
    expect(routePath("/kor")).toBe("/");
    expect(routePath("/xyz/gallery")).toBe("/xyz/gallery");
  });

  it("keeps marketing params everywhere", () => {
    const search = "?utm_source=reddit&utm_medium=social&utm_campaign=x&gclid=a&gbraid=b&wbraid=c&fbclid=d&msclkid=e&rdt_cid=g&ttclid=h&twclid=i&ref=f";
    expect(cleanSearch("/", search)).toBeNull();
    expect(cleanSearch("/gallery/starlit-koi", `${search}&junk=1`)).toBe(search);
    expect(cleanSearch("/", "?utm_=1")).toBe("");
    expect(cleanSearch("/", "?UTM_SOURCE=1")).toBe("");
  });

  it("leaves requests carrying Next internals alone", () => {
    expect(cleanSearch("/gallery", "?_rsc=abc&junk=1")).toBeNull();
    expect(cleanSearch("/gallery", "?__nextDataReq=1&junk=1")).toBeNull();
    expect(cleanSearch("/gallery", "?__next_preview=1&junk=1")).toBeNull();
    expect(cleanSearch("/gallery", "?_next_x=1&junk=1")).toBeNull();
  });

  it("keeps encoded values byte for byte", () => {
    const search = "?q=%E3%82%B3%E3%82%A4+fish%26chips&sort=name";
    expect(cleanSearch("/gallery", `${search}&j%C3%BCnk=%FF`)).toBe(search);
    expect(cleanSearch("/search", "?q=a%2Bb%3Dc&x=1")).toBe("?q=a%2Bb%3Dc");
    expect(cleanSearch("/search", "?%71=koi")).toBeNull();
    expect(cleanSearch("/search", "?%ZZ=1&q=koi")).toBe("?q=koi");
  });

  it("keeps repeated allowed params and drops repeated unknown ones", () => {
    expect(cleanSearch("/gallery", "?type=fish&x=1&type=crop&x=2&planet=a&planet=b")).toBe(
      "?type=fish&type=crop&planet=a&planet=b",
    );
  });
});

describe("isGuardedPage", () => {
  it("guards page GETs and HEADs only", () => {
    expect(isGuardedPage("GET", "/gallery")).toBe(true);
    expect(isGuardedPage("head", "/fra/gallery")).toBe(true);
    expect(isGuardedPage("POST", "/gallery")).toBe(false);
    expect(isGuardedPage("OPTIONS", "/gallery")).toBe(false);
  });

  it("skips API, Next, asset, feed and file paths", () => {
    for (const path of [
      "/api/search",
      "/_next/static/chunks/a.js",
      "/_next/image",
      "/models/a/b.glb",
      "/models/a",
      "/card-icons/x.png",
      "/sitemap.xml",
      "/sitemaps/eng-1.xml",
      "/sitemaps/eng-1",
      "/robots.txt",
      "/rss.xml",
      "/favicon.ico",
      "/search-index/eng",
      "/item-finder-index/eng.json",
      "/community-sections.json",
      "/.well-known/security.txt",
      "/llms.txt",
    ]) {
      expect(isGuardedPage("GET", path), path).toBe(false);
    }
  });
});

describe("strayParamRedirect", () => {
  it("returns the clean search for a stray param", () => {
    expect(strayParamRedirect({ method: "GET", pathname: "/gallery", search: "?type=fish&fbclid=x&s=1" })).toBe(
      "?type=fish&fbclid=x",
    );
  });

  it("leaves router and prefetch requests alone", () => {
    for (const name of ["RSC", "Next-Router-Prefetch", "Next-Router-State-Tree", "Next-Router-Segment-Prefetch"]) {
      const headers = new Headers({ [name]: "1" });
      expect(strayParamRedirect({ method: "GET", pathname: "/gallery", search: "?junk=1", headers }), name).toBeNull();
    }
    const plain = new Headers({ accept: "text/html" });
    expect(strayParamRedirect({ method: "GET", pathname: "/gallery", search: "?junk=1", headers: plain })).toBe("");
  });

  it("leaves non-page requests alone", () => {
    expect(strayParamRedirect({ method: "GET", pathname: "/rss.xml", search: "?junk=1" })).toBeNull();
    expect(strayParamRedirect({ method: "POST", pathname: "/gallery", search: "?junk=1" })).toBeNull();
  });
});

describe("allowlist agrees with the code that writes addresses", () => {
  it("covers every directory filter, sort, view and hour", () => {
    expect(Object.keys(DIRECTORIES).sort()).toEqual([...ROUTE_SEGMENTS].sort());
    for (const segment of ROUTE_SEGMENTS) {
      const def = DIRECTORIES[segment];
      const config = {
        segment,
        facets: def.facets.map((facet) => ({ key: facet.key, options: [] })),
        sorts: [{ key: "first" }, { key: "second" }],
        hourFilter: Boolean(def.hours),
      } as unknown as BrowseConfig;
      const state: BrowseState = {
        q: "koi",
        facets: Object.fromEntries(def.facets.map((facet) => [facet.key, ["a", "b"]])),
        found: "yes",
        hour: 3,
        sort: "second",
        view: "list",
      };
      expectAllowed(`/${segment}`, serializeState(state, config));
      if (!def.hours) expect(allowedParams(`/${segment}`).has("hour"), segment).toBe(false);
    }
  });

  it("covers the outfit studio share link", () => {
    expectAllowed(
      STUDIO_PATH,
      studioSearch([1, 2], { skin: "s1", hair_color: "h1", eye_color: "e1" }, { pose: "wave", full: true }),
    );
  });

  it("covers the blueprint gallery and share form", () => {
    expectAllowed(
      BLUEPRINTS_PATH,
      blueprintSearch({ server: "tw", place: 2, style: 3, piece: "furniture.1", size: "small", sort: "new", page: 4 } as never),
    );
    expect(allowedParams(SHARE_PATH).has("edit")).toBe(true);
  });

  it("covers the market addresses", () => {
    const params = new URLSearchParams();
    writeMarketAddress(params, { view: "goods", item: "x", share: true, server: "tw" as never, query: "koi" });
    expectAllowed(MARKET_PATH, params.toString());
    expectAllowed(MARKET_PATH, new URL(marketItemHref("goods", "x", "tw" as never), "https://x").search);
    expectAllowed(MARKET_PATH, new URL(marketSearchHref("koi", "tw" as never), "https://x").search);
  });

  it("covers the calculators and planners", () => {
    expect(allowedParams("/tools/crafting-calculator").has(CRAFT_PARAM)).toBe(true);
    expect(allowedParams("/tools/house-planner").has(PLAN_PARAM)).toBe(true);
    expect(allowedParams("/tools/profit-calculator").has(SALE_PARAM)).toBe(true);
    expect(allowedParams("/tools/profit-calculator").has(MARKET_PARAM)).toBe(true);
    const pool = new URLSearchParams();
    writePoolChoice(pool, "some-pool");
    expectAllowed("/tools/starsea-call-tracker", pool.toString());
  });

  it("only lists routes that exist as pages", () => {
    for (const path of Object.keys(ROUTE_PARAMS)) {
      expect(existsSync(join(PAGES, path, "page.tsx")), path).toBe(true);
    }
  });
});
