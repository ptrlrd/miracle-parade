import { describe, expect, it, vi } from "vitest";

vi.mock("next-intl/server", () => ({ getLocale: async () => "jpn" }));

import { pageMetadata, shareCardImages, shareMeta, twitterCard } from "@/lib/seo";

describe("share card metadata", () => {
  it("points every shared page at its generated card", () => {
    const shared = shareMeta("eng", { title: "Isaki", description: "d", href: "/neighbors/isaki" });
    expect(shared.images).toEqual([
      {
        url: "https://miracleparade.com/og/eng/neighbors/isaki.png?v=2",
        width: 1200,
        height: 630,
        alt: "Isaki - Miracle Parade",
      },
    ]);
  });

  it("keeps images a page brings itself", () => {
    const own = [{ url: "https://cdn.example/a.png", width: 1600, height: 1000, alt: "a" }];
    expect(shareMeta("eng", { title: "t", description: "d", href: "/blueprints/1", images: own }).images).toBe(own);
  });

  it("does not repeat the site name in the alt text", () => {
    expect(shareCardImages("eng", "/", "Petit Planet Wiki | Miracle Parade")[0].alt).toBe(
      "Petit Planet Wiki | Miracle Parade",
    );
  });

  it("sends a large picture card to X with the same image", () => {
    const images = shareCardImages("kor", "/event-center", "Calendar");
    expect(twitterCard(images)).toEqual({ card: "summary_large_image", images });
  });

  it("wires page metadata in the page locale without moving the canonical", async () => {
    const meta = await pageMetadata("/tools/gifts", { title: "プレゼント検索", description: "説明" });
    expect(meta.alternates?.canonical).toBe("/jpn/tools/gifts");
    expect(meta.openGraph?.images).toEqual([
      expect.objectContaining({ url: "https://miracleparade.com/og/jpn/tools/gifts.png?v=2", width: 1200, height: 630 }),
    ]);
    expect(meta.twitter).toEqual({ card: "summary_large_image", images: meta.openGraph?.images });
  });
});
