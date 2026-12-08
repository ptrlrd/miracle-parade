import { describe, expect, it } from "vitest";
import { sectionTabs, sectionTitleKey } from "@/lib/entity-links";
import { DATABASE_NAV, isActive } from "./nav";

describe("isActive", () => {
  it("keeps the entry of a tab group active on every tab of the group", () => {
    expect(isActive("/shops", "/shops")).toBe(true);
    expect(isActive("/currencies/moon-coin", "/shops")).toBe(true);
    expect(isActive("/starsea", "/starsea")).toBe(true);
    expect(isActive("/starsea/pearl-shoal", "/starsea")).toBe(true);
    expect(isActive("/starsea-call", "/starsea")).toBe(true);
    expect(isActive("/starsea-call/lantern-tide", "/starsea")).toBe(true);
  });

  it("does not light Starsea up for the tracker tool or a lookalike path", () => {
    expect(isActive("/tools/starsea-call-tracker", "/starsea")).toBe(false);
    expect(isActive("/tools/starsea-call-tracker", "/tools")).toBe(true);
    expect(isActive("/starsea-voyage", "/starsea")).toBe(false);
    expect(isActive("/starsea-call", "/shops")).toBe(false);
  });
});

describe("section tabs", () => {
  it("groups a section with the sections sharing its navigation entry", () => {
    expect(sectionTabs("currencies")).toEqual(["shops", "currencies"]);
    expect(sectionTabs("starsea")).toEqual(["starsea", "starsea-call"]);
    expect(sectionTabs("starsea-call")).toEqual(["starsea", "starsea-call"]);
    expect(sectionTabs("furniture")).toBeUndefined();
  });

  it("adds no navigation entry for Starsea Call", () => {
    expect(DATABASE_NAV.map((item) => item.key as string)).not.toContain("starsea-call");
  });

  it("titles the Starsea Call list with its own name", () => {
    expect(sectionTitleKey("starsea-call")).toBe("browse.sectionTabs.starsea-call");
    expect(sectionTitleKey("starsea")).toBe("nav.starsea");
  });
});
