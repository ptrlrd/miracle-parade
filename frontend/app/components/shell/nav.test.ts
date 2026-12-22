import { describe, expect, it } from "vitest";
import { ROUTE_SEGMENTS, sectionTitleKey } from "@/lib/entity-links";
import { COMMUNITY_NAV, DATABASE_NAV, isActive, isNew, MENU_ITEMS, NAV_GROUPS, OFF_MENU_KEYS, NAV_ITEMS, PASSPORT_ITEM } from "./nav";

describe("isActive", () => {
  it("lights an entry up on its own list and pages only", () => {
    expect(isActive("/shops", "/shops")).toBe(true);
    expect(isActive("/shops/loomix-mart", "/shops")).toBe(true);
    expect(isActive("/currencies/moon-coin", "/shops")).toBe(false);
    expect(isActive("/currencies/moon-coin", "/currencies")).toBe(true);
    expect(isActive("/starsea/pearl-shoal", "/starsea")).toBe(true);
    expect(isActive("/starsea-call", "/starsea")).toBe(false);
    expect(isActive("/starsea-call/lantern-tide", "/starsea-call")).toBe(true);
    expect(isActive("/islets/minnow-shallows", "/starsea")).toBe(false);
    expect(isActive("/islets/minnow-shallows", "/islets")).toBe(true);
    expect(isActive("/furniture-sets/stargazer", "/furniture")).toBe(false);
    expect(isActive("/furniture-sets/stargazer", "/furniture-sets")).toBe(true);
    expect(isActive("/outfit-sets/clover-stroll", "/clothing")).toBe(false);
    expect(isActive("/outfit-sets", "/outfit-sets")).toBe(true);
  });

  it("does not light a section up for a tool or a lookalike path", () => {
    expect(isActive("/tools/starsea-call-tracker", "/starsea")).toBe(false);
    expect(isActive("/tools/starsea-call-tracker", "/tools")).toBe(true);
    expect(isActive("/starsea-voyage", "/starsea")).toBe(false);
    expect(isActive("/tools/item-finder", "/items")).toBe(false);
    expect(isActive("/", "/")).toBe(true);
    expect(isActive("/shops", "/")).toBe(false);
  });
});

describe("sections", () => {
  it("gives every section its own navigation entry", () => {
    const keys = DATABASE_NAV.map((item) => item.key as string);
    expect([...keys].sort()).toEqual([...ROUTE_SEGMENTS].sort());
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("lists every navigation entry once in the browse menu groups", () => {
    const grouped = NAV_GROUPS.flatMap((group) => [...group.items] as string[]);
    const entries = NAV_ITEMS.map((item) => item.key as string).filter((key) => key !== "home");
    expect([...grouped].sort()).toEqual([...entries].sort());
  });

  it("ends the first phone menu row with the guides tile and keeps every entry once", () => {
    const keys = MENU_ITEMS.map((item) => item.key as string);
    expect(keys[3]).toBe("guides");
    expect(keys[0]).not.toBe("guides");
    expect(new Set(keys).size).toBe(keys.length);
    expect([...keys].sort()).toEqual(
      NAV_ITEMS.map((item) => item.key as string).filter((key) => key !== "home" && !OFF_MENU_KEYS.includes(key as never)).sort(),
    );
    expect(keys).not.toContain("memos");
  });

  it("puts Vignettes in the menu next to the furniture sets, in a browse group and in the footer list", () => {
    const keys = MENU_ITEMS.map((item) => item.key as string);
    expect(keys.indexOf("vignettes")).toBe(keys.indexOf("furniture-sets") + 1);
    expect(NAV_GROUPS.some((group) => (group.items as readonly string[]).includes("vignettes"))).toBe(true);
    expect(COMMUNITY_NAV.map((item) => item.key as string)).toContain("vignettes");
  });

  it("titles every section with its navigation name", () => {
    for (const segment of ROUTE_SEGMENTS) expect(sectionTitleKey(segment)).toBe(`nav.${segment}`);
  });
});

describe("new badges", () => {
  it("marks only the passport", () => {
    expect(isNew(PASSPORT_ITEM.key)).toBe(true);
    expect(isNew("market")).toBe(false);
  });

  it("lights the passport item up on its own page", () => {
    expect(isActive("/tools/passport", PASSPORT_ITEM.href)).toBe(true);
    expect(isActive("/tools/gifts", PASSPORT_ITEM.href)).toBe(false);
  });
});
