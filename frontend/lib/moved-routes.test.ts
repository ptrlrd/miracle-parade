// @ts-expect-error next ships this compiled module without type declarations
import { match, compile } from "next/dist/compiled/path-to-regexp";
import { describe, expect, it } from "vitest";
import { isPageRoute } from "@/lib/route-table";
import { currentPath, MOVED_ROUTES, movedRules } from "@/lib/moved-routes";
import { slugIndexBySegment } from "@/lib/backend";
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
    expect(redirectFor("/tools/outfit-studio")).toBe("/tools/my-look");
    expect(redirectFor("/tools/friend-board")).toBe("/tools/yoohoo");
    expect(redirectFor("/calendar")).toBe("/event-center");
    expect(redirectFor("/gallery")).toBe("/omnidex");
  });

  it("keeps the language prefix", () => {
    expect(redirectFor("/jpn/tools/outfit-studio")).toBe("/jpn/tools/my-look");
    expect(redirectFor("/fra/tools/friend-board")).toBe("/fra/tools/yoohoo");
    expect(redirectFor("/kor/calendar")).toBe("/kor/event-center");
    expect(redirectFor("/chs/gallery")).toBe("/chs/omnidex");
  });

  it("drops the English prefix in the same step", () => {
    expect(redirectFor("/eng/calendar")).toBe("/event-center");
    expect(redirectFor("/eng/gallery/starlit-koi")).toBe("/omnidex/starlit-koi");
  });

  it("keeps sub-paths", () => {
    expect(redirectFor("/gallery/starlit-koi")).toBe("/omnidex/starlit-koi");
    expect(redirectFor("/jpn/gallery/starlit-koi")).toBe("/jpn/omnidex/starlit-koi");
    expect(redirectFor("/gallery/plump-tomato/")).toBe("/omnidex/plump-tomato");
  });

  it("goes straight to the final address for older moves", () => {
    expect(redirectFor("/tools/events")).toBe("/event-center");
    expect(redirectFor("/jpn/tools/events")).toBe("/jpn/event-center");
    expect(redirectFor("/tools/market-board")).toBe("/market");
    expect(redirectFor("/blueprints/abc")).toBe("/minicorner/abc");
  });

  it("leaves the unmoved sections alone", () => {
    expect(redirectFor("/guides")).toBeNull();
    expect(redirectFor("/guides/home-rating")).toBeNull();
    expect(redirectFor("/jpn/guides")).toBeNull();
    expect(redirectFor("/omnidex")).toBeNull();
    expect(redirectFor("/event-center")).toBeNull();
    expect(redirectFor("/tools/my-look")).toBeNull();
    expect(redirectFor("/tools/yoohoo")).toBeNull();
  });

  it("reads share picture addresses made before the move", () => {
    expect(currentPath("/gallery/starlit-koi")).toBe("/omnidex/starlit-koi");
    expect(currentPath("/tools/outfit-studio")).toBe("/tools/my-look");
    expect(currentPath("/calendar")).toBe("/event-center");
    expect(currentPath("/gallerys")).toBe("/gallerys");
    expect(currentPath("/guides")).toBe("/guides");
    expect(readCardPath(["eng", "gallery", "starlit-koi.png"])).toEqual({ locale: "eng", href: "/omnidex/starlit-koi" });
    expect(readCardPath(["jpn", "tools", "friend-board.png"])).toEqual({ locale: "jpn", href: "/tools/yoohoo" });
  });

  it("only ever redirects to a page that exists", () => {
    for (const [, to] of MOVED_ROUTES) expect(isPageRoute(to), to).toBe(true);
    for (const [from] of MOVED_ROUTES) expect(isPageRoute(from), from).toBe(false);
  });

  it("serves the Omnidex under its own segment while the backend keeps calling it gallery", () => {
    const index = slugIndexBySegment({
      slugs: { gallery: ["starlit-koi"], recipes: ["tea"] },
      redirects: { gallery: { "old-koi": "starlit-koi" } },
    });
    expect(Object.keys(index.slugs).sort()).toEqual(["omnidex", "recipes"]);
    expect(index.slugs.omnidex).toEqual(["starlit-koi"]);
    expect(index.redirects.omnidex).toEqual({ "old-koi": "starlit-koi" });
    expect(slugIndexBySegment(null)).toEqual({ slugs: {}, redirects: {} });
  });
});
