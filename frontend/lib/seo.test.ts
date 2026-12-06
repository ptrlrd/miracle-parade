import { describe, expect, it } from "vitest";
import { clip, fitTitle } from "@/lib/seo";

describe("clip", () => {
  it("leaves short text alone", () => {
    expect(clip("A short line.")).toBe("A short line.");
  });

  it("ends at a sentence when one fits", () => {
    const text = `${"First sentence that is long enough to count as most of the room, with more detail in it. "}${"x".repeat(200)}`;
    expect(clip(text)).toBe(
      "First sentence that is long enough to count as most of the room, with more detail in it.",
    );
  });

  it("ends at a word with an ellipsis otherwise", () => {
    const clipped = clip("word ".repeat(80));
    expect(clipped.length).toBeLessThanOrEqual(160);
    expect(clipped.endsWith("word…")).toBe(true);
  });
});

describe("fitTitle", () => {
  it("keeps the site name when there is room", () => {
    expect(fitTitle("Shops")).toEqual({ title: "Shops - Petit Planet", shown: "Shops - Petit Planet" });
  });

  it("drops the site name from a long title", () => {
    const fitted = fitTitle("Making Friends in the Starsea", "Petit Planet Guide");
    expect(fitted.title).toEqual({ absolute: "Making Friends in the Starsea - Petit Planet Guide" });
  });

  it("does not repeat the site name", () => {
    expect(fitTitle("About Miracle Parade").shown).toBe("About Miracle Parade - Petit Planet Wiki");
  });
});
