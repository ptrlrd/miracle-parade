import { afterEach, describe, expect, it, vi } from "vitest";

const backend = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock("@/lib/backend", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/backend")>()),
  backendUrl: () => "http://backend.test",
  backendGet: backend.get,
}));

import { getNews, getNewsDetail, newsHref, normalizeNewsItem } from "./api";
import { hasOurTake } from "./index-policy";
import { newsInstant, newsModified, takeParagraphs } from "./news";

const OLD = {
  category: "event",
  curated: false,
  date: "2026-12-04",
  id: "season-of-snowfall-is-now-live-167638",
  officialId: "167638",
  officialTitle: "Season of Snowfall Is Now Live!",
  officialTitles: { eng: "Season of Snowfall Is Now Live!" },
  publishedAt: "2026-12-04T12:00:00",
  sourceUrl: "https://planet.hoyoverse.com/en-us/news?detail=167638",
  summary: {},
  tags: [],
  title: { eng: "Season of Snowfall Is Now Live!" },
};

afterEach(() => backend.get.mockReset());

describe("news from a backend that predates the page fields", () => {
  it("fills every new field from the old ones", () => {
    const item = normalizeNewsItem(OLD as never);
    expect(item.slug).toBe(OLD.id);
    expect(newsHref(item.slug)).toBe(`/news/${OLD.id}`);
    expect(item.image).toBeNull();
    expect(item.hasBody).toBe(false);
    expect(item.take).toBeNull();
    expect(hasOurTake(item as never)).toBe(false);
    expect(takeParagraphs("")).toEqual([]);
    expect(item.keyDates).toEqual([]);
    expect(item.rewards).toEqual([]);
    expect(item.related).toEqual([]);
    expect(item.publishedUtc).toBe("2026-12-04T12:00:00Z");
    expect(item.updatedAt).toBe(item.publishedUtc);
    expect(newsInstant(item)).toBe("2026-12-04T12:00:00Z");
    expect(newsModified(item)).toBe("2026-12-04T12:00:00Z");
  });

  it("falls back to the date when there is no publication time", () => {
    const bare: Record<string, unknown> = { ...OLD };
    delete bare.publishedAt;
    expect(normalizeNewsItem(bare as never).publishedUtc).toBe("2026-12-04T00:00:00Z");
  });

  it("keeps real values when the backend sends them", () => {
    const item = normalizeNewsItem({
      ...OLD,
      slug: "season-of-snowfall",
      image: "https://fastcdn.hoyoverse.com/a.jpg",
      take: { eng: "Our take." },
      publishedUtc: "2026-12-04T04:00:00Z",
    } as never);
    expect(item.slug).toBe("season-of-snowfall");
    expect(item.image).toBe("https://fastcdn.hoyoverse.com/a.jpg");
    expect(hasOurTake(item)).toBe(true);
    expect(item.publishedUtc).toBe("2026-12-04T04:00:00Z");
  });

  it("lists items and opens a detail page by id when there is no detail route", async () => {
    backend.get.mockImplementation(async (path: string) => (path === "/api/news" ? [OLD] : null));
    const [listed] = await getNews();
    expect(newsHref(listed.slug)).toBe(`/news/${OLD.id}`);
    const detail = await getNewsDetail(OLD.id, "eng");
    expect(detail?.body).toBeNull();
    expect(detail?.slug).toBe(OLD.id);
    expect(detail?.sourceUrl).toBe(OLD.sourceUrl);
    expect(await getNewsDetail("missing", "eng")).toBeNull();
  });
});
