import { describe, expect, it } from "vitest";
import {
  communityPageHref,
  communitySectionHref,
  isSectionName,
  matchingPages,
  readCommunitySections,
  sectionNamed,
  sectionSlug,
  sectionSlugsIn,
  tidySectionName,
} from "./community";
import { entityHref } from "./entity-links";
import { prepareIndex, searchIndex, type IndexEntry } from "./search-index";
import { detailPaths, STATIC_PATHS } from "./sitemap";

const SECTIONS = [
  { slug: "emotes-poses", name: "Emotes & Poses", count: 2 },
  { slug: "music", name: "Music", count: 1 },
];

describe("community section names", () => {
  it("makes the same slug the API makes", () => {
    expect(sectionSlug("Emotes & Poses")).toBe("emotes-poses");
    expect(sectionSlug("  MUSIC!  ")).toBe("music");
    expect(sectionSlug("Café Menu")).toBe("cafe-menu");
    expect(sectionSlug("音楽 2")).toBe("2");
    expect(sectionSlug("音楽")).toBe("");
  });

  it("tidies a typed name before it is sent", () => {
    expect(tidySectionName("  Emotes   and  Poses ")).toBe("Emotes and Poses");
    expect(tidySectionName("Ｍusic")).toBe("Music");
  });

  it("accepts 2 to 40 characters with something to build an address from", () => {
    expect(isSectionName("Em")).toBe(true);
    expect(isSectionName("E".repeat(40))).toBe(true);
    expect(isSectionName("E")).toBe(false);
    expect(isSectionName("E".repeat(41))).toBe(false);
    expect(isSectionName("   ")).toBe(false);
    expect(isSectionName("音楽")).toBe(false);
    expect(isSectionName("!!")).toBe(false);
  });

  it("finds the section a typed name already belongs to", () => {
    expect(sectionNamed(SECTIONS, "emotes poses")?.name).toBe("Emotes & Poses");
    expect(sectionNamed(SECTIONS, "MUSIC")?.slug).toBe("music");
    expect(sectionNamed(SECTIONS, "Fishing")).toBeUndefined();
    expect(sectionNamed(SECTIONS, "音楽")).toBeUndefined();
  });

  it("keeps only well-formed sections from a response", () => {
    expect(readCommunitySections(SECTIONS)).toEqual(SECTIONS);
    expect(readCommunitySections([SECTIONS[1], { slug: "", name: "x", count: 1 }, null, 3])).toEqual(
      [SECTIONS[1]],
    );
    expect(readCommunitySections(null)).toEqual([]);
    expect(readCommunitySections({ detail: "Not found." })).toEqual([]);
  });
});

describe("community links", () => {
  it("puts the section in a page address", () => {
    expect(communitySectionHref("music")).toBe("/wiki/music");
    expect(communityPageHref("music", "first-song")).toBe("/wiki/music/first-song");
    expect(entityHref({ kind: "page", slug: "first-song", sectionSlug: "music" })).toBe(
      "/wiki/music/first-song",
    );
    expect(entityHref({ kind: "page", slug: "first-song" })).toBe("/wiki");
  });

  it("leaves every other kind on its own segment", () => {
    expect(entityHref({ kind: "critter", slug: "starlit-koi" })).toBe("/gallery/starlit-koi");
    expect(entityHref({ kind: "islet", slug: "ember-reef", sectionSlug: "music" })).toBe(
      "/islets/ember-reef",
    );
    expect(entityHref({ kind: "guide", slug: "making-money" })).toBe("/guides/making-money");
  });

  it("links a search hit on a page into its section", () => {
    const entries = [
      { id: "page.1", kind: "page", slug: "first-song", name: "First Song", catalogNo: 1, sectionSlug: "music" },
      { id: "guide.1", kind: "guide", slug: "song-guide", name: "Song Guide", catalogNo: 1 },
    ] as unknown as IndexEntry[];
    const hrefs = searchIndex(prepareIndex(entries), "song", 5).flatMap((group) =>
      group.results.map((result) => result.href),
    );
    expect(hrefs.sort()).toEqual(["/guides/song-guide", "/wiki/music/first-song"]);
  });

  it("lists each section and each page once in the sitemap", () => {
    expect(STATIC_PATHS).toContain("/wiki");
    expect(sectionSlugsIn(["music/first-song", "music/second-song", "emotes/wave"])).toEqual([
      "music",
      "emotes",
    ]);
    expect(
      detailPaths({
        gallery: ["starlit-koi"],
        guides: ["あ"],
        wiki: ["music/first-song", "music/second-song", "emotes/wave"],
      }),
    ).toEqual([
      "/gallery/starlit-koi",
      "/guides/%E3%81%82",
      "/wiki/music",
      "/wiki/emotes",
      "/wiki/music/first-song",
      "/wiki/music/second-song",
      "/wiki/emotes/wave",
    ]);
    expect(detailPaths({ wiki: [] })).toEqual([]);
  });

  it("lists the redeem codes page at its own address and not under the guides", () => {
    expect(STATIC_PATHS).toContain("/redeemable-codes");
    const listed = detailPaths({ guides: ["redeem-codes", "farming"] });
    expect(listed).toEqual(["/guides/farming"]);
    expect(entityHref({ kind: "guide", slug: "redeem-codes" })).toBe("/redeemable-codes");
    expect(entityHref({ kind: "guide", slug: "farming" })).toBe("/guides/farming");
  });
});

describe("searching one section", () => {
  const pages = [
    { name: "First Song", description: "Played at the café." },
    { name: "Wave", description: "An emote." },
  ];

  it("matches names and descriptions without minding case or accents", () => {
    expect(matchingPages(pages, "")).toEqual(pages);
    expect(matchingPages(pages, "  SONG ")).toEqual([pages[0]]);
    expect(matchingPages(pages, "cafe")).toEqual([pages[0]]);
    expect(matchingPages(pages, "emote")).toEqual([pages[1]]);
    expect(matchingPages(pages, "zzz")).toEqual([]);
  });
});
