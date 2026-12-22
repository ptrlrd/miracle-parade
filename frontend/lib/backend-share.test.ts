import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ cacheLife: () => undefined, cacheTag: () => undefined }));
vi.mock("next/server", () => ({ connection: async () => undefined }));

import { backendGetShared } from "@/lib/backend";

function answer(body: unknown): Response {
  return new Response(JSON.stringify(body), { status: 200 });
}

beforeEach(() => {
  vi.stubEnv("MP_API_URL", "http://backend.test");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("backend reads", () => {
  it("fetches one path once when several pages ask for it at the same time", async () => {
    const fetcher = vi.fn(async () => answer([{ id: "furniture.1" }]));
    vi.stubGlobal("fetch", fetcher);
    const found = await Promise.all([
      backendGetShared("/api/furniture?langs=jpn"),
      backendGetShared("/api/furniture?langs=jpn"),
      backendGetShared("/api/furniture?langs=jpn"),
    ]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(found).toEqual([[{ id: "furniture.1" }], [{ id: "furniture.1" }], [{ id: "furniture.1" }]]);
  });

  it("fetches again once the first read has finished", async () => {
    const fetcher = vi.fn(async () => answer([]));
    vi.stubGlobal("fetch", fetcher);
    await backendGetShared("/api/item?langs=eng");
    await backendGetShared("/api/item?langs=eng");
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("keeps different paths apart", async () => {
    const fetcher = vi.fn(async () => answer([]));
    vi.stubGlobal("fetch", fetcher);
    await Promise.all([backendGetShared("/api/item?langs=eng"), backendGetShared("/api/item?langs=jpn")]);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("lets a failed read be tried again by the next caller", async () => {
    const fetcher = vi.fn(async () => new Response("no", { status: 500 }));
    vi.stubGlobal("fetch", fetcher);
    await expect(backendGetShared("/api/item?langs=eng")).rejects.toThrow();
    fetcher.mockImplementation(async () => answer([{ id: "item.1" }]));
    expect(await backendGetShared("/api/item?langs=eng")).toEqual([{ id: "item.1" }]);
  });
});
