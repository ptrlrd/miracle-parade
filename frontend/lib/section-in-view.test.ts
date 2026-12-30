import { describe, expect, it } from "vitest";
import { sectionInView } from "@/lib/section-in-view";

const LINE = 140;

function pageAt(scrollY: number, hidden: string[] = []) {
  const tops = { map: 300, "guicang-grove": 1800, "the-named-springs": 2900, "wellspring-garden": 4000, about: 6300 };
  return Object.entries(tops).map(([id, at]) => {
    const top = at - scrollY;
    return { id, top, inBand: top >= 100 && top <= 380, shown: !hidden.includes(id) };
  });
}

describe("the section that the contents list marks", () => {
  it("is the heading that reached the line, or the next one coming into view", () => {
    expect(sectionInView(pageAt(1700), LINE)).toBe("guicang-grove");
    expect(sectionInView(pageAt(1500), LINE)).toBe("guicang-grove");
  });

  it("is the parent section after a link to a sub-heading deep inside it", () => {
    expect(sectionInView(pageAt(5200), LINE)).toBe("wellspring-garden");
    expect(sectionInView(pageAt(2400), LINE)).toBe("guicang-grove");
  });

  it("is none above the first heading and never a heading that is not shown", () => {
    expect(sectionInView(pageAt(-500), LINE)).toBeNull();
    expect(sectionInView(pageAt(5200, ["wellspring-garden"]), LINE)).toBe("the-named-springs");
  });
});
