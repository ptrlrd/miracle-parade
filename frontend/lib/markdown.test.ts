import { describe, expect, it } from "vitest";
import { headingId, splitSections, tableOfContents } from "./markdown";

describe("markdown helpers", () => {
  it("makes anchors from headings, Japanese included", () => {
    expect(headingId("Where to fish?")).toBe("where-to-fish");
    expect(headingId("釣れる場所")).toBe("釣れる場所");
  });

  it("lists top-level headings and skips code fences", () => {
    const text = "# One\n\n```\n## not a heading\n```\n\n## Two **bold**\n### Deeper";
    expect(tableOfContents(text)).toEqual([
      { id: "one", title: "One" },
      { id: "two-bold", title: "Two bold" },
    ]);
  });

  it("splits a text into an intro and one section per heading", () => {
    const text = "A tip.\n\n## Best spots\n\n- Pond\n- River\n\n### Detail\n\nMore.\n\n## Trivia\n\nIt glows.";
    expect(splitSections(text)).toEqual({
      intro: "A tip.",
      sections: [
        { id: "best-spots", title: "Best spots", body: "- Pond\n- River\n\n### Detail\n\nMore." },
        { id: "trivia", title: "Trivia", body: "It glows." },
      ],
    });
    expect(splitSections("Just a note.")).toEqual({ intro: "Just a note.", sections: [] });
  });
});
