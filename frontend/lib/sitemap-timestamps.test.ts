import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const backend = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock("@/lib/backend", () => ({
  backendUrl: () => "http://backend.test",
  backendGetShared: backend.get,
}));

import { GET as indexRoute } from "@/app/sitemap.xml/route";
import { GET as childRoute } from "@/app/sitemaps/[file]/route";
import { GET as allIndexRoute } from "@/app/sitemap-all.xml/route";
import {
  mainSitemapXml,
  modifiedTimes,
  sitemapEntries,
  sitemapXml,
  TIMESTAMP_SOURCE_TIMEOUT_MS,
} from "./sitemap";

const SLUGS = {
  slugs: { guides: ["making-money"], recipes: ["mount-veggie-mash"] },
  redirects: {},
};

function respond(overrides: Record<string, () => unknown> = {}) {
  backend.get.mockImplementation(async (path: string) => {
    if (overrides[path]) return overrides[path]();
    if (path === "/api/slugs") return SLUGS;
    if (path === "/api/guide")
      return [{ slug: "making-money", updatedAt: "2026-12-01T08:30:00+00:00" }];
    if (path === "/api/page") return [];
    if (path === "/api/datasets") return [{ key: "crops", updatedAt: "2026-11-02T00:00:00+00:00" }];
    return null;
  });
}

function xmlFor(entries: Awaited<ReturnType<typeof sitemapEntries>>) {
  return sitemapXml(entries, "eng", 1)!;
}

describe("sitemap timestamps", () => {
  beforeEach(() => {
    backend.get.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("adds lastmod from the sources that answer", async () => {
    respond();
    const xml = xmlFor(await sitemapEntries());
    expect(xml).toContain("/guides/making-money</loc><lastmod>2026-12-01T08:30:00+00:00</lastmod>");
    expect(xml).toContain("/data/crops</loc><lastmod>2026-11-02T00:00:00+00:00</lastmod>");
    expect(xml).toContain("/recipes/mount-veggie-mash</loc></url>");
  });

  it.each([
    ["rejects", () => Promise.reject(new Error("500"))],
    [
      "throws",
      () => {
        throw new Error("500");
      },
    ],
    ["returns a non-array", () => ({ detail: "nope" })],
    ["returns nothing", () => null],
  ])("still lists every URL when the guide source %s", async (_name, behavior) => {
    respond({ "/api/guide": behavior });
    const entries = await sitemapEntries();
    const xml = xmlFor(entries);
    expect(entries.map((entry) => entry.path)).toContain("/guides/making-money");
    expect(xml).toContain("/guides/making-money</loc></url>");
    expect(xml).toContain("/data/crops</loc><lastmod>");
    expect(entries.length).toBeGreaterThan(50);
  });

  it("does not let a hanging source hold the sitemap", async () => {
    vi.useFakeTimers();
    respond({ "/api/page": () => new Promise(() => {}) });
    const pending = modifiedTimes();
    await vi.advanceTimersByTimeAsync(TIMESTAMP_SOURCE_TIMEOUT_MS + 1);
    const modified = await pending;
    expect(modified.get("/guides/making-money")).toBe("2026-12-01T08:30:00+00:00");
  });

  it("builds the all-languages index without asking for timestamps", async () => {
    respond();
    await allIndexRoute();
    const asked = backend.get.mock.calls.map(([path]) => path);
    expect(asked).not.toContain("/api/guide");
    expect(asked).not.toContain("/api/page");
    expect(asked).not.toContain("/api/datasets/news");
  });

  it("does not ask for news timestamps", async () => {
    respond();
    await sitemapEntries();
    expect(backend.get.mock.calls.map(([path]) => path)).not.toContain("/api/datasets/news");
  });

  it("serves a flat urlset with lastmod at /sitemap.xml", async () => {
    respond();
    const xml = await (await indexRoute()).text();
    expect(xml).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(xml).not.toContain("<sitemapindex");
    expect(xml).toContain(
      "<url><loc>https://miracleparade.com/guides/making-money</loc><lastmod>2026-12-01T08:30:00+00:00</lastmod></url>",
    );
    expect(xml).not.toMatch(/changefreq|priority/);
    expect(xml).not.toContain("/fra/");
  });

  it("still serves the flat list when dates do not load", async () => {
    respond({
      "/api/guide": () => null,
      "/api/page": () => null,
      "/api/datasets": () => null,
    });
    const xml = await (await indexRoute()).text();
    expect(xml).toContain("<urlset");
    expect(xml).toContain("<loc>https://miracleparade.com/guides/making-money</loc></url>");
  });

  it("falls back to an index when the list exceeds the per-file limit", () => {
    const entries = [{ path: "/a" }, { path: "/b" }, { path: "/c" }];
    expect(mainSitemapXml(entries, 3)).toContain("<urlset");
    const xml = mainSitemapXml(entries, 2);
    expect(xml).toContain("<sitemapindex");
    expect(xml).toContain("/sitemaps/eng-1.xml");
  });

  it("answers 404 for the child sitemap while the flat file is in use", async () => {
    respond();
    const response = await childRoute(new Request("https://miracleparade.com/sitemaps/eng-1.xml"), {
      params: Promise.resolve({ file: "eng-1.xml" }),
    });
    expect(response.status).toBe(404);
  });
});
