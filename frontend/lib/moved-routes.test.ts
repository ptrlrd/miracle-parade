// @ts-expect-error next ships this compiled module without type declarations
import { match, compile } from "next/dist/compiled/path-to-regexp";
import { describe, expect, it } from "vitest";
import { isPageRoute } from "@/lib/route-table";
import { currentPath, MOVED_ROUTES, movedRules } from "@/lib/moved-routes";
import { readCardPath } from "@/lib/share-card/url";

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
    expect(readCardPath(["eng", "blueprints", "abc.png"])).toEqual({ locale: "eng", href: "/minicorner/abc" });
    expect(readCardPath(["jpn", "gallery", "starlit-koi.png"])).toEqual({ locale: "jpn", href: "/gallery/starlit-koi" });
  });

  it("only ever redirects to a page that exists", () => {
    for (const [, to] of MOVED_ROUTES) expect(isPageRoute(to), to).toBe(true);
    for (const [from] of MOVED_ROUTES) expect(isPageRoute(from), from).toBe(false);
  });
});
