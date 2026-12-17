import { describe, expect, it } from "vitest";
import eng from "@/messages/eng.json";
import jpn from "@/messages/jpn.json";
import { mergeMessages, type MessageTree } from "@/i18n/messages";
import { sitePages, SITE_PAGE_SOURCES } from "@/lib/site-pages";
import { searchSitePages } from "@/lib/site-search";
import { STATIC_PATHS } from "@/lib/sitemap";
import { TOOL_LINKS } from "@/lib/tool-links";

const english = sitePages(eng);
const japanese = sitePages(mergeMessages(eng as MessageTree, jpn as MessageTree));
const hrefs = (query: string, pages = english, limit = 5) => searchSitePages(pages, query, limit).map((page) => page.href);

describe("site page search", () => {
  it("finds My Look by its title and by its old name", () => {
    expect(hrefs("my look")[0]).toBe("/tools/outfit-studio");
    expect(hrefs("MY LOOK")[0]).toBe("/tools/outfit-studio");
    expect(hrefs("ＭＹ　ＬＯＯＫ")[0]).toBe("/tools/outfit-studio");
    expect(hrefs("outfit studio")[0]).toBe("/tools/outfit-studio");
    expect(hrefs("Outfit Studio")[0]).toBe("/tools/outfit-studio");
    expect(hrefs("outfit-studio")[0]).toBe("/tools/outfit-studio");
  });

  it("finds the passport page", () => {
    expect(hrefs("passport")[0]).toBe("/tools/passport");
    expect(hrefs("planet passport")[0]).toBe("/tools/passport");
  });

  it("finds the renamed sections by their old names", () => {
    expect(hrefs("friend board")[0]).toBe("/tools/friend-board");
    expect(hrefs("yoohoo")[0]).toBe("/tools/friend-board");
    expect(hrefs("gallery")).toContain("/gallery");
    expect(hrefs("omnidex")[0]).toBe("/gallery");
    expect(hrefs("guides")).toContain("/guides");
    expect(hrefs("life guide")[0]).toBe("/guides");
    expect(hrefs("event center")[0]).toBe("/calendar");
  });

  it("finds a tool by one word of its title", () => {
    expect(hrefs("studio")).toContain("/tools/outfit-studio");
    expect(hrefs("outfit")).toContain("/tools/outfit-studio");
  });

  it("finds tools by their keywords", () => {
    expect(hrefs("dress up")[0]).toBe("/tools/outfit-studio");
    expect(hrefs("wardrobe")[0]).toBe("/tools/outfit-studio");
    expect(hrefs("floor plan")[0]).toBe("/tools/house-planner");
    expect(hrefs("presents")[0]).toBe("/tools/gifts");
    expect(hrefs("greenmarket")[0]).toBe("/market");
    expect(hrefs("checklist")[0]).toBe("/dailies");
  });

  it("ranks an exact title above keyword matches", () => {
    expect(hrefs("calendar")[0]).toBe("/calendar");
    expect(hrefs("event clock")[0]).toBe("/calendar");
    expect(hrefs("birthdays")).toContain("/calendar");
  });

  it("ignores accents and case", () => {
    expect(hrefs("CALENDÁR")[0]).toBe("/calendar");
  });

  it("finds the Japanese title and still knows the English one", () => {
    const studio = jpn.toolsPage.items.studio.title;
    expect(searchSitePages(japanese, studio, 5)[0]).toMatchObject({ href: "/tools/outfit-studio", title: studio });
    expect(hrefs("着せ替え", japanese)[0]).toBe("/tools/outfit-studio");
    expect(hrefs("outfit studio", japanese)[0]).toBe("/tools/outfit-studio");
  });

  it("finds nothing for unrelated words or a single letter", () => {
    for (const query of ["salmon", "zzzz", "wooden chair", "a", "", "  ", "xylophone"]) {
      expect(hrefs(query), query).toEqual([]);
    }
  });

  it("keeps to the limit", () => {
    expect(searchSitePages(english, "planner", 2)).toHaveLength(2);
  });
});

describe("site page list", () => {
  it("covers every tool once and only pages the sitemap lists", () => {
    const listed = SITE_PAGE_SOURCES.map((source) => source.href);
    expect(new Set(listed).size).toBe(listed.length);
    for (const tool of TOOL_LINKS) expect(listed).toContain(tool.href);
    const known = new Set<string>([...STATIC_PATHS, "/account", "/contribute", "/guides/redeem-codes"]);
    for (const href of listed) expect(known.has(href), href).toBe(true);
  });

  it("gives every page an English title and every tool keywords", () => {
    for (const page of english) {
      expect(page.title, page.key).not.toBe(page.key);
      if (page.tool) expect(page.keywords.length, page.key).toBeGreaterThan(0);
    }
  });
});
