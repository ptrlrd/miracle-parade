import { describe, expect, it } from "vitest";
import { fileSlug, shareLinks, studioUrl } from "./share-text";

describe("studioUrl", () => {
  it("builds the absolute address with the locale prefix", () => {
    expect(studioUrl("eng", "?wear=1&full=1")).toBe("https://miracleparade.com/tools/outfit-studio?wear=1&full=1");
    expect(studioUrl("jpn", "")).toBe("https://miracleparade.com/jpn/tools/outfit-studio");
  });
});

describe("shareLinks", () => {
  const url = "https://miracleparade.com/fra/tools/outfit-studio?wear=1.2&full=1";

  it("encodes the post for X and Bluesky without repeating the link", () => {
    const links = shareLinks({ url, text: `Ma tenue « Étoile » & co ${url}`, title: "Ma tenue" });
    const x = new URL(links.x);
    expect(x.origin + x.pathname).toBe("https://x.com/intent/post");
    expect(x.searchParams.get("text")).toBe(`Ma tenue « Étoile » & co ${url}`);
    expect(links.x).not.toContain(" ");
    const sky = new URL(links.bluesky);
    expect(sky.origin + sky.pathname).toBe("https://bsky.app/intent/compose");
    expect(sky.searchParams.get("text")).toBe(`Ma tenue « Étoile » & co ${url}`);
  });

  it("adds the link when the edited post left it out", () => {
    const links = shareLinks({ url, text: "  Just text ", title: "T" });
    expect(new URL(links.x).searchParams.get("text")).toBe(`Just text ${url}`);
    expect(new URL(shareLinks({ url, text: "", title: "" }).bluesky).searchParams.get("text")).toBe(url);
  });

  it("links Facebook and Reddit with the address and a title", () => {
    const links = shareLinks({ url, text: "x", title: "Mon look" });
    expect(new URL(links.facebook).searchParams.get("u")).toBe(url);
    const reddit = new URL(links.reddit);
    expect(reddit.origin + reddit.pathname).toBe("https://www.reddit.com/submit");
    expect(reddit.searchParams.get("url")).toBe(url);
    expect(reddit.searchParams.get("title")).toBe("Mon look");
  });
});

describe("fileSlug", () => {
  it("makes a file name from any title", () => {
    expect(fileSlug("Blossoming Gardenia")).toBe("blossoming-gardenia");
    expect(fileSlug("Café « Noir »!")).toBe("cafe-noir");
    expect(fileSlug("花咲くクチナシ")).toBe("花咲くクチナシ");
    expect(fileSlug("ブラックのドレス")).toBe("ブラックのドレス");
    expect(fileSlug("!!!")).toBe("outfit");
  });
});
