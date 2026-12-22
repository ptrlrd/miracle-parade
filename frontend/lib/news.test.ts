import { describe, expect, it } from "vitest";
import {
  adjacentNews,
  newsArticleData,
  newsDescription,
  newsInstant,
  newsModified,
  takeParagraphs,
} from "./news";
import type { NewsDetail } from "./api";

const base = {
  id: "winter-event-10",
  slug: "winter-event",
  date: "2026-12-04",
  category: "event",
  title: { eng: "Winter Event" },
  summary: {},
  officialTitle: "Winter Event",
  sourceUrl: "https://planet.hoyoverse.com/en-us/news?detail=10",
  tags: [],
  publishedUtc: "2026-12-04T04:00:00Z",
  image: "https://fastcdn.hoyoverse.com/c.jpg",
  hasBody: true,
  bodyLocales: ["eng"],
  take: {},
  keyDates: [],
  rewards: [],
  related: [],
  body: null,
} as unknown as NewsDetail;

describe("news helpers", () => {
  it("splits a take into paragraphs on blank lines", () => {
    expect(takeParagraphs("One\nstill one.\n\n\n  Two.  \n\n")).toEqual(["One still one.", "Two."]);
    expect(takeParagraphs("  ")).toEqual([]);
  });

  it("uses the real instant when known and the day otherwise", () => {
    expect(newsInstant(base)).toBe("2026-12-04T04:00:00Z");
    expect(newsInstant({ date: "2026-12-04" })).toBe("2026-12-04T00:00:00Z");
  });

  it("never reports a modified time before the publication time", () => {
    expect(newsModified(base)).toBe("2026-12-04T04:00:00Z");
    expect(newsModified({ ...base, updatedAt: "2026-12-10T08:30:00Z" })).toBe("2026-12-10T08:30:00Z");
    expect(newsModified({ ...base, updatedAt: "2026-12-01T00:00:00Z" })).toBe("2026-12-04T04:00:00Z");
    expect(newsModified({ ...base, updatedAt: "junk" })).toBe("2026-12-04T04:00:00Z");
  });

  it("finds the neighbors in a newest-first list", () => {
    const list = [{ slug: "c" }, { slug: "b" }, { slug: "a" }];
    expect(adjacentNews(list, "b")).toEqual({ newer: { slug: "c" }, older: { slug: "a" } });
    expect(adjacentNews(list, "c")).toEqual({ newer: null, older: { slug: "b" } });
    expect(adjacentNews(list, "a")).toEqual({ newer: { slug: "b" }, older: null });
    expect(adjacentNews(list, "x")).toEqual({ newer: null, older: null });
  });

  it("describes a post from our summary, then our take, then the fallback", () => {
    const fallback = "Winter Event. Official announcement, December 3, 2026.";
    expect(newsDescription({ summary: { eng: "Lead." }, take: { eng: "Take." } }, "eng", fallback)).toBe("Lead.");
    expect(newsDescription({ summary: {}, take: { eng: "First para.\n\nSecond." } }, "eng", fallback)).toBe("First para.");
    expect(newsDescription({ summary: {}, take: {} }, "eng", fallback)).toBe(fallback);
  });

  it("builds article data that points at the official post", () => {
    const data = newsArticleData({ ...base, updatedAt: "2026-12-10T08:30:00Z" }, "eng", "Winter Event", "Lead.", "/news/winter-event");
    expect(data).toMatchObject({
      "@type": "NewsArticle",
      headline: "Winter Event",
      datePublished: "2026-12-04T04:00:00Z",
      dateModified: "2026-12-10T08:30:00Z",
      image: ["https://fastcdn.hoyoverse.com/c.jpg"],
      isBasedOn: "https://planet.hoyoverse.com/en-us/news?detail=10",
      mainEntityOfPage: "https://miracleparade.com/news/winter-event",
    });
    expect(newsArticleData({ ...base, image: null }, "eng", "h", "d", "/news/x")).not.toHaveProperty("image");
  });
});
