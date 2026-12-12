import { describe, expect, it } from "vitest";
import { absolute, rssXml } from "./rss";

describe("the RSS feed", () => {
  it("escapes text, links pages absolutely and dates items", () => {
    const xml = rssXml([
      {
        id: "change-2026-12-12-1",
        title: "Dish prices & ranges <new>",
        link: absolute("/data/cooking"),
        date: "2026-12-12",
        description: 'Prices "from" ingredients',
      },
    ]);
    expect(xml).toContain(
      "<title>Dish prices &amp; ranges &lt;new&gt;</title>",
    );
    expect(xml).toContain(
      "<link>https://miracleparade.com/data/cooking</link>",
    );
    expect(xml).toContain("<pubDate>Sat, 12 Dec 2026 12:00:00 GMT</pubDate>");
    expect(xml).toContain(
      '<atom:link href="https://miracleparade.com/rss.xml" rel="self"',
    );
    expect(xml).toContain("&quot;from&quot;");
  });

  it("keeps outside links as they are", () => {
    expect(absolute("https://example.com/a")).toBe("https://example.com/a");
    expect(absolute("guides")).toBe("https://miracleparade.com/guides");
  });
});
