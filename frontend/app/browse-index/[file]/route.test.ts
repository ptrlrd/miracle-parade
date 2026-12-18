import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));

const loadBrowseData = vi.fn();

vi.mock("@/lib/browse-load", async () => {
  const actual = await vi.importActual<typeof import("@/lib/browse-load")>("@/lib/browse-load");
  return { ...actual, loadBrowseData: (...args: unknown[]) => loadBrowseData(...args) };
});

import { GET } from "./route";

const call = (file: string) => GET(new Request("http://x/browse-index/" + file), { params: Promise.resolve({ file }) });

beforeEach(() => {
  loadBrowseData.mockReset();
});

describe("GET /browse-index/[file]", () => {
  it.each(["gallery.xxx.json", "nope.eng.json", "gallery.eng", "../gallery.eng.json", "gallery.eng.json.map", ""])(
    "answers 404 for %j without loading anything",
    async (file) => {
      const response = await call(file);
      expect(response.status).toBe(404);
      expect(loadBrowseData).not.toHaveBeenCalled();
    },
  );

  it("answers the items as cacheable JSON", async () => {
    loadBrowseData.mockResolvedValue({ config: { segment: "gallery" }, items: [{ id: "critter.1" }] });
    const response = await call("gallery.jpn.json");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/json; charset=utf-8");
    expect(response.headers.get("cache-control")).toBe("public, max-age=600, s-maxage=600, stale-while-revalidate=3000");
    expect(await response.json()).toEqual({ items: [{ id: "critter.1" }] });
    expect(loadBrowseData).toHaveBeenCalledWith("gallery", "jpn");
  });

  it("answers 503 without a cache header when the data cannot be loaded", async () => {
    loadBrowseData.mockRejectedValue(new Error("backend down"));
    const response = await call("gallery.eng.json");
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBeNull();
  });
});
