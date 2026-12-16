import { describe, expect, it } from "vitest";
import eng from "@/messages/eng.json";
import { HERO_TOOLS, TOOL_GROUPS, TOOL_LINKS } from "@/lib/tool-links";

describe("tool groups", () => {
  it("places every tool exactly once, as a hero tool or in one group", () => {
    const placed = [...HERO_TOOLS.map((tool) => tool.key), ...TOOL_GROUPS.flatMap((group) => group.tools)];
    expect([...placed].sort()).toEqual(TOOL_LINKS.map((tool) => tool.key).sort());
  });

  it("names every group in English", () => {
    for (const group of TOOL_GROUPS) {
      expect(eng.toolsPage.groups[group.key].trim()).not.toBe("");
    }
  });
});
