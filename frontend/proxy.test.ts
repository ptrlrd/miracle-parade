import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const known = new Set([
  "recipes/fruity-popcorn",
  "furniture/old-chair",
  "recipes/inspo-card-old-chair",
  "recipes/inspo-card-lost-thing",
  "furniture/hidden-only",
]);

vi.mock("@/lib/api", () => ({
  hasEntityPage: async (segment: string, slug: string) => known.has(`${segment}/${slug}`),
  movedEntitySlug: async () => null,
  hasCommunitySection: async () => false,
}));

import { LOCALES } from "@/i18n/locales";
import { PAGE_ROUTES } from "@/lib/route-table";
import { proxy } from "./proxy";

afterEach(() => vi.unstubAllGlobals());

const visit = (path: string) => proxy(new NextRequest(`https://miracleparade.com${path}`));

describe("missing entity pages", () => {
  it.each([
    "/recipes/not-a-real-recipe",
    "/furniture/not-a-real-thing",
    "/fra/recipes/not-a-real-recipe",
    "/clothing/not-a-real-thing",
  ])("%s answers 404", async (path) => {
    vi.stubGlobal("fetch", async () => new Response("<html>missing</html>", { status: 200 }));
    const response = await visit(path);
    expect(response.status).toBe(404);
  });

  it("lets a known entity through", async () => {
    const response = await visit("/recipes/fruity-popcorn");
    expect(response.status).toBe(200);
  });
});

describe("Inspo Card recipes", () => {
  it.each([
    ["/recipes/inspo-card-old-chair", "https://miracleparade.com/furniture/old-chair#craft"],
    ["/fra/recipes/inspo-card-old-chair", "https://miracleparade.com/fra/furniture/old-chair#craft"],
    ["/recipes/inspo-card-old-chair/", "https://miracleparade.com/furniture/old-chair/#craft"],
  ])("%s redirects permanently to the item section", async (path, target) => {
    const response = await visit(path);
    expect(response.status).toBe(308);
    expect(response.headers.get("location")).toBe(target);
  });

  it("keeps a card whose item has no page as a normal page", async () => {
    const response = await visit("/recipes/inspo-card-lost-thing");
    expect(response.status).toBe(200);
  });

  it("answers 404 for a card that does not exist even when its item does", async () => {
    vi.stubGlobal("fetch", async () => new Response("<html>missing</html>", { status: 200 }));
    const response = await visit("/recipes/inspo-card-hidden-only");
    expect(response.status).toBe(404);
  });
});

describe("noindex header for translated folders", () => {
  const translated = LOCALES.filter((locale) => locale !== "eng");
  const sample = (route: string) => route.replace(/\[\.\.\.?\w+\]|\[\w+\]/g, "sample");

  it.each([
    "/jpn",
    "/jpn/",
    "/fra/recipes",
    "/fra/furniture/old-chair",
    "/fra/furniture/not-a-real-thing",
    "/jpn/recipes/inspo-card-old-chair",
    "/jpn/no-such-page",
    "/kor/guides/life-guide",
  ])("%s carries noindex, follow", async (path) => {
    vi.stubGlobal("fetch", async () => new Response("<html>missing</html>", { status: 200 }));
    const response = await visit(path);
    expect(response.headers.get("x-robots-tag")).toBe("noindex, follow");
  });

  it.each(["/", "/recipes", "/furniture/old-chair", "/guides/life-guide", "/no-such-page", "/jpnx"])(
    "%s carries no robots header",
    async (path) => {
      vi.stubGlobal("fetch", async () => new Response("<html>missing</html>", { status: 200 }));
      const response = await visit(path);
      expect(response.headers.get("x-robots-tag")).toBeNull();
    },
  );

  it("marks every page route in every translated folder and none in English", async () => {
    vi.stubGlobal("fetch", async () => new Response("<html>missing</html>", { status: 200 }));
    for (const route of PAGE_ROUTES) {
      const path = sample(route);
      expect((await visit(path)).headers.get("x-robots-tag"), path).toBeNull();
      for (const locale of translated) {
        const localized = `/${locale}${path === "/" ? "" : path}`;
        expect((await visit(localized)).headers.get("x-robots-tag"), localized).toBe("noindex, follow");
      }
    }
  });
});
