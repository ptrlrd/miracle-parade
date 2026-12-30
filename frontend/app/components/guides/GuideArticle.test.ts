import { describe, expect, it, vi } from "vitest";

const guide = vi.hoisted(() => ({
  id: "guide.redeem-codes",
  slug: "redeem-codes",
  kind: "guide",
  name: { eng: "Redeem Codes" },
  description: { eng: "Every code." },
  category: { value: null },
  createdAt: "2026-12-06T10:10:58Z",
  updatedAt: "2026-12-25T02:00:00Z",
  contentUpdatedAt: "2026-12-22T07:39:27Z",
  authors: [],
}));
const table = vi.hoisted(() => ({
  title: {},
  sections: [{ id: "codes", columns: [], rows: [{ code: "9ANAGW395R5Z", firstSeen: "2026-12-26" }] }],
}));

vi.mock("next/navigation", () => ({ notFound: vi.fn() }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "fra",
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/app/components/guides/RedeemCodeTable", () => ({ RedeemCodeTable: () => null }));
vi.mock("@/app/components/guides/GuideTables", () => ({ guideAppendix: async () => null }));
vi.mock("@/app/components/guides/WrittenArticle", () => ({
  WrittenArticle: () => null,
  writtenMetadata: async (page: { updatedAt: string }) => ({ modified: page.updatedAt }),
}));
vi.mock("@/i18n/navigation", () => ({ Link: () => null }));
vi.mock("@/lib/api", () => ({ getGuide: async (slug: string) => ({ ...guide, slug }) }));
vi.mock("@/lib/data-tables", () => ({ getDataTable: async () => table }));
vi.mock("@/lib/season-pace", async (original) => ({
  ...(await original<typeof import("@/lib/season-pace")>()),
  readSeasonTracks: () => ({ tracks: [], passLabel: "Travel Pass" }),
  dailyAmount: () => 4,
}));
vi.mock("@/lib/today", () => ({ today: async () => "2026-12-26" }));
const asked = vi.hoisted(() => [] as string[]);
vi.mock("@/lib/season-now", () => ({
  seasonName: () => "the guide's own name",
  seasonEndNow: async (season: string) => {
    asked.push(season);
    return { at: 0, over: false };
  },
}));

import { GuideArticle, guideMetadata } from "./GuideArticle";

describe("guide dates", () => {
  it("dates the codes page by its newest code in the article and in the head", async () => {
    const article = await GuideArticle({ slug: "redeem-codes" });
    expect(article.props.page.updatedAt).toBe("2026-12-26");
    expect(await guideMetadata("redeem-codes")).toEqual({ modified: "2026-12-26" });
  });

  it("leaves every other guide's date alone", async () => {
    const article = await GuideArticle({ slug: "making-money" });
    expect(article.props.page.updatedAt).toBe(guide.updatedAt);
  });
});

const daysLeftIn = (article: Awaited<ReturnType<typeof GuideArticle>>) => article.props.lead.props.children[0].props;
const paceLinkIn = (article: Awaited<ReturnType<typeof GuideArticle>>) => article.props.lead.props.children[1];

describe("a guide to a place that came with a season", () => {
  it("shows the season line of its own season, by the season's translated name", async () => {
    asked.length = 0;
    const article = await GuideArticle({ slug: "snowspring-planet" });
    expect(asked).toEqual(["season-of-snowfall"]);
    expect(daysLeftIn(article)).toMatchObject({ season: "detail.seasonOfSnowfall", overNote: "place.seasonOver" });
    expect(article.props.foldQuestions).toBe(false);
    expect(paceLinkIn(article)).toBeNull();
    expect(article.props.afterOpening).toBeUndefined();
  });

  it("changes nothing for the season guide and for guides without a season", async () => {
    asked.length = 0;
    const season = await GuideArticle({ slug: "season-of-snowfall" });
    expect(daysLeftIn(season)).toMatchObject({ season: "the guide's own name", overNote: undefined });
    expect(season.props.foldQuestions).toBe(true);
    expect(paceLinkIn(season).props.children.props.href).toBe("#season-pace");
    expect(season.props.afterOpening).toBeDefined();
    const plain = await GuideArticle({ slug: "making-money" });
    expect(plain.props.afterOpening).toBeUndefined();
    expect(plain.props.lead).toBeUndefined();
    expect(plain.props.foldQuestions).toBe(true);
    expect(asked).toEqual(["season-of-snowfall"]);
  });
});
