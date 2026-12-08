import { describe, expect, it } from "vitest";
import { sectionTabs, sectionTitleKey, tileSegments } from "@/lib/entity-links";
import { DATABASE_NAV, isActive } from "./nav";

describe("isActive", () => {
  it("keeps the entry of a tab group active on every tab of the group", () => {
    expect(isActive("/shops", "/shops")).toBe(true);
    expect(isActive("/currencies/moon-coin", "/shops")).toBe(true);
    expect(isActive("/starsea", "/starsea")).toBe(true);
    expect(isActive("/starsea/pearl-shoal", "/starsea")).toBe(true);
    expect(isActive("/starsea-call", "/starsea")).toBe(true);
    expect(isActive("/starsea-call/lantern-tide", "/starsea")).toBe(true);
    expect(isActive("/islets", "/starsea")).toBe(true);
    expect(isActive("/islets/minnow-shallows", "/starsea")).toBe(true);
    expect(isActive("/furniture-sets", "/furniture")).toBe(true);
    expect(isActive("/furniture-sets/stargazer", "/furniture")).toBe(true);
    expect(isActive("/outfit-sets/clover-stroll", "/clothing")).toBe(true);
    expect(isActive("/outfit-sets", "/furniture")).toBe(false);
  });

  it("does not light Starsea up for the tracker tool or a lookalike path", () => {
    expect(isActive("/tools/starsea-call-tracker", "/starsea")).toBe(false);
    expect(isActive("/tools/starsea-call-tracker", "/tools")).toBe(true);
    expect(isActive("/starsea-voyage", "/starsea")).toBe(false);
    expect(isActive("/starsea-call", "/shops")).toBe(false);
    expect(isActive("/islets", "/shops")).toBe(false);
  });
});

describe("section tabs", () => {
  it("groups a section with the sections sharing its navigation entry", () => {
    expect(sectionTabs("currencies")).toEqual(["shops", "currencies"]);
    expect(sectionTabs("starsea")).toEqual(["starsea", "islets", "starsea-call"]);
    expect(sectionTabs("islets")).toEqual(["starsea", "islets", "starsea-call"]);
    expect(sectionTabs("starsea-call")).toEqual(["starsea", "islets", "starsea-call"]);
    expect(sectionTabs("furniture")).toEqual(["furniture", "furniture-sets"]);
    expect(sectionTabs("outfit-sets")).toEqual(["clothing", "outfit-sets"]);
    expect(sectionTabs("recipes")).toBeUndefined();
  });

  it("counts every tab on the home tile only for the groups that ask for it", () => {
    expect(tileSegments("shops")).toEqual(["shops", "currencies"]);
    expect(tileSegments("starsea")).toEqual(["starsea", "islets", "starsea-call"]);
    expect(tileSegments("furniture")).toEqual(["furniture"]);
    expect(tileSegments("clothing")).toEqual(["clothing"]);
    expect(tileSegments("recipes")).toEqual(["recipes"]);
  });

  it("adds no navigation entry for Starsea Call, islets or the set lists", () => {
    const keys = DATABASE_NAV.map((item) => item.key as string);
    expect(keys).not.toContain("starsea-call");
    expect(keys).not.toContain("islets");
    expect(keys).not.toContain("furniture-sets");
    expect(keys).not.toContain("outfit-sets");
  });

  it("gives Items its own entry and tile, with no tabs", () => {
    expect(DATABASE_NAV.map((item) => item.key as string)).toContain("items");
    expect(sectionTabs("items")).toBeUndefined();
    expect(tileSegments("items")).toEqual(["items"]);
    expect(sectionTitleKey("items")).toBe("nav.items");
    expect(isActive("/items/copper-trowel", "/items")).toBe(true);
    expect(isActive("/tools/item-finder", "/items")).toBe(false);
  });

  it("titles the Starsea Call list with its own name", () => {
    expect(sectionTitleKey("starsea-call")).toBe("browse.sectionTabs.starsea-call");
    expect(sectionTitleKey("starsea")).toBe("nav.starsea");
  });

  it("titles the islet list with the plural kind name", () => {
    expect(sectionTitleKey("islets")).toBe("kindsPlural.islet");
  });

  it("titles the set lists with the plural kind names", () => {
    expect(sectionTitleKey("furniture-sets")).toBe("kindsPlural.furniture-set");
    expect(sectionTitleKey("outfit-sets")).toBe("kindsPlural.outfit-set");
    expect(sectionTitleKey("furniture")).toBe("nav.furniture");
  });
});
