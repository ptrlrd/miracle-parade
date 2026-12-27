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
vi.mock("@/lib/today", () => ({ today: async () => "2026-12-26" }));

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
