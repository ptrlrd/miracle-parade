import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { countSearch, countView } from "./pulse";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("pulse", () => {
  it("posts a search without credentials", () => {
    countSearch("koi", "eng", 3, false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/editor/pulse");
    expect(init.method).toBe("POST");
    expect(init.credentials).toBe("omit");
    expect(init.keepalive).toBe(true);
    expect(JSON.parse(init.body)).toEqual({ kind: "search", query: "koi", lang: "eng", results: 3, clicked: false });
  });

  it("posts a page view the same way", () => {
    countView("/gallery", "jpn");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ kind: "view", path: "/gallery", lang: "jpn" });
  });

  it("swallows a failed request", async () => {
    fetchMock.mockRejectedValue(new Error("offline"));
    expect(() => countSearch("koi", "eng", 0, false)).not.toThrow();
    await Promise.resolve();
  });
});
