import { describe, expect, it } from "vitest";
import { firstGuidePicture, guideArtLinks, readingMinutes } from "./guide-art";

const own = "https://cdn.miracleparade.com/icons/guides/a/one.webp";

describe("guide card art", () => {
  it("takes the first picture hosted on our own CDN", () => {
    const body = `Intro\n\n![Foreign](https://example.com/x.png)\n\n![The plaza](${own})\n\n![Later](https://cdn.miracleparade.com/icons/guides/a/two.webp)`;
    expect(firstGuidePicture(body)).toEqual({ src: own, alt: "The plaza" });
    expect(firstGuidePicture("No pictures [link](/guides/a)")).toBeNull();
  });

  it("ignores pictures inside code fences", () => {
    expect(firstGuidePicture("```\n![x](" + own + ")\n```")).toBeNull();
  });

  it("lists distinct entity links in order and skips pages that are not entities", () => {
    const body =
      "[a](/recipes/noodles) [b](/guides/x) [c](/gallery/trout?x=1) [d](/recipes/noodles) [e](/neighbors/mobai) ![i](/items/skip) [f](/about/y)";
    expect(guideArtLinks(body)).toEqual([
      { segment: "recipes", slug: "noodles" },
      { segment: "gallery", slug: "trout" },
    ]);
  });

  it("estimates reading minutes with a floor of one", () => {
    expect(readingMinutes("short")).toBe(1);
    expect(readingMinutes(Array(1000).fill("word").join(" "))).toBe(5);
  });
});
