import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
    fetchMock.mockImplementation(() => Promise.resolve(reply({ items: [{ id: "a" }] })));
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
  ])("treats %s as a failure and retries on the next request", async (_name, answer) => {
    fetchMock.mockImplementationOnce(answer);
    const { requestBrowseIndex, browseIndexStatus } = await load();
    requestBrowseIndex(URL_);
    await vi.waitFor(() => expect(browseIndexStatus(URL_)).toBe("failed"));

    fetchMock.mockResolvedValueOnce(reply({ items: [{ id: "a" }] }));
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
