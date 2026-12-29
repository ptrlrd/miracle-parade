// @ts-expect-error next ships this compiled module without type declarations
import { match, compile } from "next/dist/compiled/path-to-regexp";
import { describe, expect, it } from "vitest";
import { isPageRoute } from "@/lib/route-table";
import { currentPath, MOVED_ROUTES, movedRules } from "@/lib/moved-routes";
import { readCardPath } from "@/lib/share-card/url";

const REDEEM_GUIDE_ADDRESS = "/guides/redeem-codes";
const RETIRED_GUIDE_ADDRESSES = [REDEEM_GUIDE_ADDRESS, "/guides/neighbor-gift-strategy", "/guides/things-the-game-doesnt-tell-you-2"];

function redirectFor(url: string): string | null {
  const [path, query] = url.split("?");
  for (const rule of movedRules()) {
    const hit = match(rule.source)(path);
    if (hit) {
      const target = compile(rule.destination)(hit.params as Record<string, string | string[]>);
      return query ? `${target}?${query}` : target;
    }
  }
  return null;
}

describe("moved addresses", () => {
  it("sends each old address to its new one", () => {
    expect(redirectFor("/tools/market-board")).toBe("/market");
    expect(redirectFor("/blueprints")).toBe("/minicorner");
    expect(redirectFor("/blueprints/abc")).toBe("/minicorner/abc");
  });

  it("sends the short catch records address to the tool", () => {
    expect(redirectFor("/catch-records")).toBe("/tools/catch-records");
    expect(redirectFor("/fra/catch-records")).toBe("/fra/tools/catch-records");
    expect(redirectFor("/eng/catch-records")).toBe("/tools/catch-records");
  });

  it("keeps the language prefix", () => {
    expect(redirectFor("/jpn/tools/market-board")).toBe("/jpn/market");
    expect(redirectFor("/fra/blueprints/abc")).toBe("/fra/minicorner/abc");
  });

  it("drops the English prefix in the same step", () => {
    expect(redirectFor("/eng/blueprints")).toBe("/minicorner");
    expect(redirectFor("/eng/tools/market-board")).toBe("/market");
  });

  it("keeps the query string", () => {
    expect(redirectFor("/blueprints/abc?x=1")).toBe("/minicorner/abc?x=1");
  });

  it("leaves the pages that did not move alone", () => {
    expect(redirectFor("/guides")).toBeNull();
    expect(redirectFor("/gallery")).toBeNull();
    expect(redirectFor("/gallery/starlit-koi")).toBeNull();
    expect(redirectFor("/calendar")).toBeNull();
    expect(redirectFor("/tools/outfit-studio")).toBeNull();
    expect(redirectFor("/tools/friend-board")).toBeNull();
    expect(redirectFor("/jpn/gallery")).toBeNull();
  });

  it("reads share picture addresses made before the move", () => {
    expect(currentPath("/blueprints/abc")).toBe("/minicorner/abc");
    expect(currentPath("/tools/market-board")).toBe("/market");
    expect(currentPath("/blueprintsx")).toBe("/blueprintsx");
    expect(currentPath("/gallery/starlit-koi")).toBe("/gallery/starlit-koi");
    expect(readCardPath(["eng", "blueprints", "abc.png"])).toMatchObject({ locale: "eng", href: "/minicorner/abc" });
    expect(readCardPath(["jpn", "gallery", "starlit-koi.png"])).toMatchObject({ locale: "jpn", href: "/gallery/starlit-koi" });
  });

  it("only ever redirects to a page that exists", () => {
    for (const [, to] of MOVED_ROUTES) expect(isPageRoute(to), to).toBe(true);
    for (const [from] of MOVED_ROUTES.filter(([from]) => !RETIRED_GUIDE_ADDRESSES.includes(from))) {
      expect(isPageRoute(from), from).toBe(false);
    }
  });

  it("sends the redeem codes guide to its own address in one hop for every spelling", () => {
    expect(redirectFor("/guides/redeem-codes")).toBe("/redeemable-codes");
    expect(redirectFor("/guides/redeem-codes?x=1")).toBe("/redeemable-codes?x=1");
    expect(redirectFor("/fra/guides/redeem-codes")).toBe("/fra/redeemable-codes");
    expect(redirectFor("/jpn/guides/redeem-codes?x=1")).toBe("/jpn/redeemable-codes?x=1");
    expect(redirectFor("/eng/guides/redeem-codes")).toBe("/redeemable-codes");
    expect(redirectFor("/guides/redeem-codes-extra")).toBeNull();
    expect(redirectFor("/guides/farming")).toBeNull();
    expect(isPageRoute("/redeemable-codes")).toBe(true);
  });

  it("rewrites links written with the old address", () => {
    expect(currentPath("/guides/redeem-codes")).toBe("/redeemable-codes");
    expect(currentPath("/guides/farming")).toBe("/guides/farming");
  });

  it("sends each merged guide to the guide that took it over, in every spelling", () => {
    const merges = [
      ["neighbor-gift-strategy", "neighbor-gift-guide"],
      ["things-the-game-doesnt-tell-you-2", "things-the-game-doesnt-tell-you"],
    ];
    for (const [old, merged] of merges) {
      expect(redirectFor(`/guides/${old}`)).toBe(`/guides/${merged}`);
      expect(redirectFor(`/eng/guides/${old}`)).toBe(`/guides/${merged}`);
      expect(redirectFor(`/jpn/guides/${old}`)).toBe(`/jpn/guides/${merged}`);
      expect(redirectFor(`/deu/guides/${old}?x=1`)).toBe(`/deu/guides/${merged}?x=1`);
      expect(currentPath(`/guides/${old}`)).toBe(`/guides/${merged}`);
      expect(isPageRoute(`/guides/${merged}`)).toBe(true);
      expect(redirectFor(`/guides/${merged}`)).toBeNull();
    }
    expect(redirectFor("/guides/things-the-game-doesnt-tell-you")).toBeNull();
    expect(redirectFor("/guides/neighbor-gift-guide")).toBeNull();
  });
});
