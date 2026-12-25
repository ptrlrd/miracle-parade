import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));

const getRecipeFinderData = vi.fn();

vi.mock("@/lib/calculator-data", () => ({
  getRecipeFinderData: (...args: unknown[]) => getRecipeFinderData(...args),
}));

import { GET } from "./route";

const call = (file: string) =>
  GET(new Request("http://x/finder-index/" + file), { params: Promise.resolve({ file }) });

beforeEach(() => {
  getRecipeFinderData.mockReset();
});

describe("GET /finder-index/[file]", () => {
  it.each(["xxx.json", "eng", "../eng.json", "eng.json.map", "english.json", ""])(
    "answers 404 for %j without loading anything",
    async (file) => {
      const response = await call(file);
      expect(response.status).toBe(404);
      expect(getRecipeFinderData).not.toHaveBeenCalled();
    },
  );

  it("answers the recipes, the ingredients and the dishes with no known ingredients", async () => {
    getRecipeFinderData.mockResolvedValue({
      recipes: [{ key: "bread" }],
      ingredients: [{ key: "crop.flour" }],
      unrecorded: [{ key: "mystery" }],
    });
    const response = await call("jpn.json");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("public, max-age=600, s-maxage=600, stale-while-revalidate=3000");
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(response.headers.has("access-control-allow-credentials")).toBe(false);
    expect(await response.json()).toEqual({
      recipes: [{ key: "bread" }],
      ingredients: [{ key: "crop.flour" }],
      unrecorded: [{ key: "mystery" }],
    });
    expect(getRecipeFinderData).toHaveBeenCalledWith("jpn");
  });

  it("answers 503 without a cache header when the data cannot be loaded", async () => {
    getRecipeFinderData.mockRejectedValue(new Error("backend down"));
    const response = await call("eng.json");
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBeNull();
  });
});
