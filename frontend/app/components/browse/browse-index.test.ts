import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchBrowseItems, INDEX_TIMEOUT_MS, validItems } from "./browse-index";

const GOOD = { id: "a", slug: "a", href: "/x/a", name: "A", fields: {} };
const URL_ = "/browse-index/gallery.eng.json";

function reply(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

async function load() {
  vi.resetModules();
  return import("./browse-index");
}

const fetchMock = vi.fn<(url: string) => Promise<Response>>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("requestBrowseIndex", () => {
  it("fetches once for concurrent requests and never again once loaded", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(reply({ items: [GOOD] })));
    const { requestBrowseIndex, browseIndexStatus } = await load();
    requestBrowseIndex(URL_);
    requestBrowseIndex(URL_);
    requestBrowseIndex(URL_);
    expect(browseIndexStatus(URL_)).toBe("loading");
    await vi.waitFor(() => expect(browseIndexStatus(URL_)).toBe("loaded"));
    requestBrowseIndex(URL_);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["a 503", () => Promise.resolve(reply({}, 503))],
    ["a network error", () => Promise.reject(new Error("offline"))],
    ["a body that is not JSON", () => Promise.resolve(new Response("<html>", { status: 200 }))],
    ["a body of null", () => Promise.resolve(reply(null))],
    ["a body without items", () => Promise.resolve(reply({}))],
    ["items that are not a list", () => Promise.resolve(reply({ items: "nope" }))],
    ["items that are not objects", () => Promise.resolve(reply({ items: [null, 1, "x"] }))],
    ["items without an id", () => Promise.resolve(reply({ items: [{ slug: "a" }] }))],
  ])("treats %s as a failure and retries on the next request", async (_name, answer) => {
    fetchMock.mockImplementationOnce(answer);
    const { requestBrowseIndex, browseIndexStatus } = await load();
    requestBrowseIndex(URL_);
    await vi.waitFor(() => expect(browseIndexStatus(URL_)).toBe("failed"));

    fetchMock.mockResolvedValueOnce(reply({ items: [GOOD] }));
    requestBrowseIndex(URL_);
    expect(browseIndexStatus(URL_)).toBe("loading");
    await vi.waitFor(() => expect(browseIndexStatus(URL_)).toBe("loaded"));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("keeps separate lists apart", async () => {
    fetchMock.mockImplementation(() => Promise.resolve(reply({ items: [] })));
    const { requestBrowseIndex, browseIndexStatus } = await load();
    requestBrowseIndex(URL_);
    requestBrowseIndex("/browse-index/furniture.eng.json");
    await vi.waitFor(() => expect(browseIndexStatus("/browse-index/furniture.eng.json")).toBe("loaded"));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("validItems", () => {
  it("accepts a list of usable items, including an empty one", () => {
    expect(validItems({ items: [GOOD] })).toEqual([GOOD]);
    expect(validItems({ items: [] })).toEqual([]);
  });

  it("refuses anything else", () => {
    for (const body of [null, undefined, 5, {}, { items: null }, { items: [null] }, { items: [1] }, { items: [{ ...GOOD, fields: null }] }, { items: [GOOD, { id: "b" }] }]) {
      expect(validItems(body), JSON.stringify(body)).toBeNull();
    }
  });
});

describe("fetchBrowseItems timeout", () => {
  it("fails when the request never settles", async () => {
    vi.useFakeTimers();
    try {
      fetchMock.mockImplementation(() => new Promise(() => {}));
      const pending = fetchBrowseItems(URL_);
      const caught = pending.catch((error: Error) => error.message);
      await vi.advanceTimersByTimeAsync(INDEX_TIMEOUT_MS + 1);
      expect(await caught).toMatch(/timed out/);
    } finally {
      vi.useRealTimers();
    }
  });

  it("lands in the failed state and allows a retry", async () => {
    vi.useFakeTimers();
    try {
      fetchMock.mockImplementationOnce(() => new Promise(() => {}));
      const { requestBrowseIndex, browseIndexStatus } = await load();
      requestBrowseIndex(URL_);
      expect(browseIndexStatus(URL_)).toBe("loading");
      await vi.advanceTimersByTimeAsync(INDEX_TIMEOUT_MS + 1);
      expect(browseIndexStatus(URL_)).toBe("failed");
      fetchMock.mockImplementationOnce(() => Promise.resolve(reply({ items: [GOOD] })));
      requestBrowseIndex(URL_);
      await vi.advanceTimersByTimeAsync(10);
      expect(browseIndexStatus(URL_)).toBe("loaded");
    } finally {
      vi.useRealTimers();
    }
  });
});
