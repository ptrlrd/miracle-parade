import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const known = new Set(["recipes/fruity-popcorn", "furniture/old-chair"]);

vi.mock("@/lib/api", () => ({
  hasEntityPage: async (segment: string, slug: string) => known.has(`${segment}/${slug}`),
  movedEntitySlug: async () => null,
  hasCommunitySection: async () => false,
}));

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
