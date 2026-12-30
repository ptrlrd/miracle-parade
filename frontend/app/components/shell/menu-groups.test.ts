import { describe, expect, it } from "vitest";
import eng from "@/messages/eng.json";
import { NAV_SECTIONS } from "@/lib/entity-links";
import { TOOL_LINKS } from "@/lib/tool-links";
import { activeEntry, MENU_COLUMNS, MENU_GROUPS, MENU_TOOL_KEYS, PHONE_GROUPS, PHONE_TOP_ENTRY } from "./menu-groups";
import { PASSPORT_ITEM } from "./nav";

const REACHED_FROM_THE_HEADER = [PASSPORT_ITEM.href, "/account"];
const hrefs = MENU_GROUPS.flatMap((group) => group.entries.map((entry) => entry.href));

describe("menu groups", () => {
  it("lists every section and every tool once, except the ones the header links to", () => {
    const wanted = new Set<string>([...NAV_SECTIONS, ...TOOL_LINKS].map((entry) => entry.href));
    for (const href of REACHED_FROM_THE_HEADER) wanted.delete(href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect([...hrefs].sort()).toEqual([...wanted].sort());
  });

  it("keeps every group to seven entries or fewer", () => {
    for (const group of MENU_GROUPS) expect(group.entries.length, group.key).toBeLessThanOrEqual(7);
  });

  it("shows every group once on desktop, with at most nine entries in a column", () => {
    const shown = MENU_COLUMNS.flat().map((group) => group.key);
    expect([...shown].sort()).toEqual(MENU_GROUPS.map((group) => group.key).sort());
    for (const column of MENU_COLUMNS) {
      expect(column.reduce((sum, group) => sum + group.entries.length, 0)).toBeLessThanOrEqual(9);
    }
  });

  it("offers the same entries on phones, with Guides moved to the top row", () => {
    const phone = [PHONE_TOP_ENTRY, ...PHONE_GROUPS.flatMap((group) => group.entries)].map((entry) => entry.href);
    expect(PHONE_TOP_ENTRY.href).toBe("/guides");
    expect([...phone].sort()).toEqual([...hrefs].sort());
  });

  it("has an English name for every tool", () => {
    for (const key of MENU_TOOL_KEYS) expect(eng.toolsPage.items[key].title.trim(), key).not.toBe("");
  });
});

describe("activeEntry", () => {
  it("marks one entry, the closest to the page", () => {
    expect(activeEntry("/tools")).toBe("tools");
    expect(activeEntry("/tools/outfit-studio")).toBe("tool-studio");
    expect(activeEntry("/minicorner")).toBe("tool-blueprints");
    expect(activeEntry("/minicorner/questions")).toBe("tool-questions");
    expect(activeEntry("/islets/minnow-shallows")).toBe("islets");
    expect(activeEntry("/")).toBeNull();
    expect(activeEntry(null)).toBeNull();
  });
});
