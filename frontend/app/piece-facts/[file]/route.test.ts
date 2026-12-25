import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));

const getPieceFacts = vi.fn();

vi.mock("@/lib/calculator-data", () => ({
  getPieceFacts: (...args: unknown[]) => getPieceFacts(...args),
}));

import { GET } from "./route";

const call = (file: string) =>
  GET(new Request("http://x/piece-facts/" + file), { params: Promise.resolve({ file }) });

beforeEach(() => {
  getPieceFacts.mockReset();
});

describe("GET /piece-facts/[file]", () => {
  it.each(["xxx.json", "eng", "../eng.json", "eng.json.map", ""])("answers 404 for %j without loading", async (file) => {
    expect((await call(file)).status).toBe(404);
    expect(getPieceFacts).not.toHaveBeenCalled();
  });

  it("answers the facts in the language asked for and lets them be cached", async () => {
    const facts = { pieces: { "furniture.1": { other: ["Quests"] } }, materials: [] };
    getPieceFacts.mockResolvedValue(facts);
    const response = await call("jpn.json");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("s-maxage=600");
    expect(await response.json()).toEqual(facts);
    expect(getPieceFacts).toHaveBeenCalledWith("jpn");
  });

  it("answers 503 without a cache header when the data cannot be loaded", async () => {
    getPieceFacts.mockRejectedValue(new Error("backend down"));
    const response = await call("eng.json");
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBeNull();
  });
});
