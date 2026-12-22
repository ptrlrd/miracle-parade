import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const known = new Set([
  "recipes/fruity-popcorn",
  "furniture/old-chair",
  "recipes/inspo-card-old-chair",
  "recipes/inspo-card-lost-thing",
  "furniture/hidden-only",
]);

const backend = vi.hoisted(() => ({ down: false }));

vi.mock("@/lib/api", () => ({
  backendReachable: async () => !backend.down,
  hasEntityPage: async (segment: string, slug: string) => {
    if (slug === "backend-down") throw new Error("Backend is not reachable");
    return known.has(`${segment}/${slug}`);
  },
  movedEntitySlug: async () => null,
  hasCommunitySection: async () => false,
  hasBlueprintPage: async (id: string) => id === "abcd1234",
  hasCollectionPage: async (id: string) => id === "abcd1234",
  hasCreatorPage: async (handle: string) => handle === "mochi",
}));

import { LOCALES } from "@/i18n/locales";
import { PAGE_ROUTES } from "@/lib/route-table";
import { forgetReachability } from "@/lib/reachability";
import { proxy } from "./proxy";

afterEach(() => {
  vi.unstubAllGlobals();
  backend.down = false;
  forgetReachability();
});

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

describe("minicorner posts", () => {
  it("answers 404 for an unknown post and lets a known one and the fixed pages through", async () => {
    vi.stubGlobal("fetch", async () => new Response("<html>missing</html>", { status: 200 }));
    expect((await visit("/minicorner/zzzz-unknown")).status).toBe(404);
    expect((await visit("/fra/minicorner/zzzz-unknown")).status).toBe(404);
    expect((await visit("/minicorner/abcd1234")).status).toBe(200);
    expect((await visit("/minicorner/saved")).status).toBe(200);
    expect((await visit("/minicorner/outfits")).status).toBe(200);
  });
});

describe("minicorner collections and creators", () => {
  it("answers 404 for unknown ones and lets known ones through", async () => {
    vi.stubGlobal("fetch", async () => new Response("<html>missing</html>", { status: 200 }));
    expect((await visit("/minicorner/collections/zzzz9999")).status).toBe(404);
    expect((await visit("/fra/minicorner/creators/nobody")).status).toBe(404);
    expect((await visit("/minicorner/collections/abcd1234")).status).toBe(200);
    expect((await visit("/minicorner/creators/mochi")).status).toBe(200);
  });

  it("lets a signed-in visitor open a collection that is not public", async () => {
    const request = new NextRequest("https://miracleparade.com/minicorner/collections/zzzz9999", {
      headers: { cookie: "mp_session=abc" },
    });
    expect((await proxy(request)).status).toBe(200);
  });
});

describe("backend unreachable", () => {
  it.each(["/neighbors/backend-down", "/fra/recipes/backend-down"])("%s answers 503 with the designed page", async (path) => {
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      asked.push(url);
      return new Response("<html>unavailable</html>", { status: 200 });
    });
    const response = await visit(path);
    expect(response.status).toBe(503);
    expect(await response.text()).toBe("<html>unavailable</html>");
    expect(asked[0]).toMatch(/\/(eng|fra)\/unavailable$/);
  });

  it("falls back to plain text with 503 when the page cannot be fetched", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new Error("down");
    });
    const response = await visit("/neighbors/backend-down");
    expect(response.status).toBe(503);
  });
});

describe("listing pages without a backend", () => {
  it.each([
    ["/vie/furniture", "furniture.vie"],
    ["/vie/neighbors", "neighbors.vie"],
    ["/vie/recipes", "recipes.vie"],
    ["/vie/gallery", "gallery.vie"],
    ["/vie", "neighbors.vie"],
    ["/vie/furniture/page/2", "furniture.vie"],
    ["/gallery", "gallery.eng"],
  ])("%s answers 503 when its data is not cached", async (path, file) => {
    backend.down = true;
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      asked.push(url);
      return url.includes("/browse-index/")
        ? new Response("Unavailable", { status: 503 })
        : new Response("<html>unavailable</html>", { status: 200 });
    });
    const response = await visit(path);
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(asked[0]).toMatch(new RegExp(`/browse-index/${file}\\.json$`));
    expect(asked.at(-1)).toMatch(/\/unavailable$/);
  });

  it("keeps serving a page whose data is cached", async () => {
    backend.down = true;
    vi.stubGlobal("fetch", async () => new Response("{}", { status: 200 }));
    expect((await visit("/furniture")).status).toBe(200);
  });

  it("lets the request through when the data check itself fails", async () => {
    backend.down = true;
    vi.stubGlobal("fetch", async () => {
      throw new Error("connect refused");
    });
    expect((await visit("/furniture")).status).toBe(200);
  });

  it("does not look at the data while the backend is up", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new Error("must not be called");
    });
    expect((await visit("/ind/furniture")).status).toBe(200);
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
