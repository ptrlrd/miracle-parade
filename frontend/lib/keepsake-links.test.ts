import { describe, expect, it } from "vitest";
import { keepsakeSectionRows, KEEPSAKE_ANCHOR } from "./keepsake-links";
import type { LoadedSection } from "./data-blocks";

const section = {
  id: "archiboos",
  title: "Which Archiboo each Neighbor takes",
  columns: [
    { key: "neighbor", label: "Neighbor", type: "items" },
    { key: "archiboo", label: "Archiboo", type: "items" },
    { key: "total", label: "Total", type: "number" },
  ],
  rows: [
    [[{ name: "Isaki", href: "/neighbors/isaki" }], [{ name: "White Archiboo", href: "/currencies/white-archiboo" }], 344],
    [[{ name: "Unlinked" }], [{ name: "White Archiboo", href: "/currencies/white-archiboo" }], 10],
  ],
  source: { id: "archiboos", columns: [], rows: [] },
} as unknown as LoadedSection;

describe("keepsake section links", () => {
  it("sends the Neighbor column to that Neighbor's Keepsake section and leaves other cells alone", () => {
    const out = keepsakeSectionRows(section);
    expect(out.rows[0][0]).toEqual([{ name: "Isaki", href: `/neighbors/isaki#${KEEPSAKE_ANCHOR}` }]);
    expect(out.rows[0][1]).toEqual(section.rows[0][1]);
    expect(out.rows[0][2]).toBe(344);
    expect(out.rows[1][0]).toEqual([{ name: "Unlinked" }]);
  });

  it("returns a section without a Neighbor column untouched", () => {
    const plain = { ...section, columns: section.columns.slice(1) } as LoadedSection;
    expect(keepsakeSectionRows(plain)).toBe(plain);
  });
});
