import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const backend = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock("@/lib/backend", () => ({
  backendUrl: () => "http://backend.test",
  backendGetShared: backend.get,
}));

vi.mock("@/lib/today", () => ({ today: async () => "2026-12-26" }));

import leftOutPages from "@/lib/left-out-pages.json";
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
  slugs: { guides: ["making-money"], recipes: ["mount-veggie-mash"], news: ["winter-event", "plain-notice"] },
  redirects: {},
};

function respond(overrides: Record<string, () => unknown> = {}) {
  backend.get.mockImplementation(async (path: string) => {
    if (overrides[path]) return overrides[path]();
    if (path === "/api/slugs") return SLUGS;
    if (path === "/api/guide")
      return [
        {
          slug: "making-money",
          updatedAt: "2026-12-22T07:33:33+00:00",
          contentUpdatedAt: "2026-12-01T08:30:00+00:00",
        },
      ];
    if (path === "/api/page") return [];
    if (path === "/api/news") return [
        { slug: "winter-event", updatedAt: "2026-12-10T08:30:00Z", take: { eng: "Our take." } },
        { slug: "plain-notice", updatedAt: "2026-12-11T08:30:00Z", take: {} },
      ];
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
    expect(xml).toContain("/recipes/mount-veggie-mash</loc></url>");
  });

  it("ignores a row update that did not change the English text", async () => {
    respond();
    expect(xmlFor(await sitemapEntries())).not.toContain("2026-12-22");
  });

  it("leaves lastmod out when the backend does not know when the text changed", async () => {
    respond({ "/api/guide": () => [{ slug: "making-money", updatedAt: "2026-12-22T07:33:33+00:00" }] });
    expect(xmlFor(await sitemapEntries())).toContain("/guides/making-money</loc></url>");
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
    expect(xml).not.toMatch(/miracleparade\.com\/data[/<]/);
    expect(entries.length).toBeGreaterThan(50);
  });

  describe("the redeemable codes page", () => {
    const WRITTEN = "2026-12-22T07:39:27+00:00";
    const guide = () => [{ slug: "redeem-codes", updatedAt: "2026-12-25T01:00:00Z", contentUpdatedAt: WRITTEN }];
    const table = (rows: unknown) => () => ({ title: {}, sections: [{ id: "codes", columns: [], rows }] });
    const lastmod = async (codes: () => unknown) => {
      respond({ "/api/guide": guide, "/api/datasets/redeem-codes": codes });
      return (await sitemapEntries()).find((entry) => entry.path === "/redeemable-codes")?.lastmod;
    };

    it("takes the day a newer code was added", async () => {
      expect(await lastmod(table([{ code: "9ANAGW395R5Z", firstSeen: "2026-12-26" }]))).toBe("2026-12-26");
    });

    it("keeps the guide's own date when no code is newer, whenever the list was checked", async () => {
      expect(await lastmod(table([{ code: "PTPL1204", firstSeen: "2026-12-06", checked: "2026-12-26" }]))).toBe(WRITTEN);
    });

    it("keeps the guide's own date when the code list does not load", async () => {
      expect(await lastmod(() => Promise.reject(new Error("500")))).toBe(WRITTEN);
      expect(await lastmod(() => ({ detail: "nope" }))).toBe(WRITTEN);
    });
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
  });

  it("lists only news pages that have our take, with the time their official text last changed", async () => {
    respond();
    const xml = xmlFor(await sitemapEntries());
    expect(xml).toContain("/news/winter-event</loc><lastmod>2026-12-10T08:30:00Z</lastmod>");
    expect(xml).not.toContain("plain-notice");
  });

  it("lists kept pages and hubs but no left-out or utility page", async () => {
    respond({
      "/api/slugs": () => ({
        slugs: {
          furniture: [...leftOutPages.furniture, "simple-brazier-stand", "spring-bloom-round-chair"],
          gallery: [...leftOutPages.gallery, "baobab-tree"],
        },
        redirects: {},
      }),
    });
    const paths = (await sitemapEntries()).map((entry) => entry.path);
    expect(paths.filter((path) => /^\/(furniture|gallery)(\/|$)/.test(path)).sort()).toEqual([
      "/furniture",
      "/furniture/simple-brazier-stand",
      "/furniture/spring-bloom-round-chair",
      "/gallery",
      "/gallery/baobab-tree",
      "/gallery/trivia",
    ]);
    for (const path of ["/gallery/lilac-crown-garlic", "/privacy", "/developers", "/developers/icons", "/images", "/changelog", "/minicorner/questions"]) {
      expect(paths, path).not.toContain(path);
    }
    expect(paths).toContain("/minicorner");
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
