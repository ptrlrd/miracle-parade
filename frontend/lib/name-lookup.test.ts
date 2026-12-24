import { describe, expect, it } from "vitest";
import { GUIDE_ALIASES, NEIGHBOR_ALIASES } from "@/lib/address-aliases";
import {
  addressKey,
  buildLookup,
  guessTarget,
  MAX_VISITED,
  suggestionsAt,
  suggestionsFor,
  type NameRow,
} from "@/lib/name-lookup";

const ROWS: NameRow[] = [
  ["guide", "house-upgrades", { eng: "House Upgrades: Every Size", chs: "房屋升级" }],
  ["guide", "glenns-goods", { eng: "Glenn's Goods: Daily Stock" }],
  ["guide", "how-to-unlock-terraforming", { eng: "How to Unlock Terraforming" }],
  ["guide", "making-friends-in-the-starsea", { eng: "Making Friends in the Starsea" }],
  ["guide", "trading-and-gifting", { eng: "Can You Trade in Petit Planet?" }],
  ["guide", "first-week-walkthrough", { eng: "Your First Week in Petit Planet" }],
  ["guide", "things-the-game-doesnt-tell-you", { eng: "Things the Game Doesn't Tell You" }],
  ["guide", "cooking", { eng: "Cooking: Chef Levels", chs: "烹饪" }],
  ["guide", "season-of-snowfall", { eng: "Season of Snowfall" }],
  ["guide", "radiant-creatures", { eng: "Radiant Creatures" }],
  ["guide", "how-to-earn-dough", { eng: "How to Earn Dough" }],
  ["recipe", "tomato-fish-pizza", { eng: "Tomato Fish Pizza", chs: "番茄炸鱼披萨" }],
  ["recipe", "wrapped-shrimp-fry", { eng: "Wrapped Shrimp Fry", chs: "裹裹虾炸鱼" }],
  ["recipe", "bombed-mushroom-meat", { eng: "Bombed Mushroom Meat", chs: "轰炸大菇肉" }],
  ["recipe", "inspo-card-old-chair", { eng: "Old Chair Card" }],
  ["neighbor", "medowlyn", { eng: "Medowlyn", chs: "绵朵莉", jpn: "メドウリン" }],
  ["neighbor", "rebella", { eng: "Rebella", chs: "热贝尔" }],
  ["neighbor", "glenn", { eng: "Glenn", chs: "格连" }],
  ["item", "wood-scrap", { eng: "Wood Scrap", fra: "Chute de bois" }],
  ["item", "melon", { eng: "Melon" }],
  ["crop", "strawberry-plant", { eng: "Strawberry" }],
  ["furniture", "paper-lantern", { eng: "Lantern" }],
  ["item", "lantern", { eng: "Lantern" }],
  ["critter", "moon-koi", { eng: "Moon Koi" }],
  ["critter", "moon-koi-2", { eng: "Moon Koi" }],
  ["page", "community-note", { eng: "Community Note" }],
  ["mystery-kind", "odd", { eng: "Odd" }],
];

const lookup = buildLookup(ROWS);
const guess = (path: string) => guessTarget(lookup, path)?.href ?? null;

describe("addressKey", () => {
  it("makes names and slugs comparable across spacing, case, marks and apostrophes", () => {
    expect(addressKey("Wood Scrap")).toBe("wood-scrap");
    expect(addressKey("Glenn's Goods")).toBe("glenns-goods");
    expect(addressKey("things-the-game-doesnt-tell-you")).toBe("things-the-game-doesnt-tell-you");
    expect(addressKey("裹裹虾炸鱼")).toBe("裹裹虾炸鱼");
    expect(addressKey("  --  ")).toBe("");
    expect(addressKey("กุ้งทอด")).toBe("กุ้งทอด");
  });
});

describe("guessed guide topics", () => {
  it.each([
    ["/guides/home-upgrade", "/guides/house-upgrades"],
    ["/guides/house-upgrade", "/guides/house-upgrades"],
    ["/guides/housing", "/guides/house-upgrades"],
    ["/guides/glenn-store", "/guides/glenns-goods"],
    ["/guides/terraforming", "/guides/how-to-unlock-terraforming"],
    ["/guides/unlock-terraforming", "/guides/how-to-unlock-terraforming"],
    ["/guides/multiplayer", "/guides/making-friends-in-the-starsea"],
    ["/guides/trade", "/guides/trading-and-gifting"],
    ["/guides/first-week-day-by-day-story", "/guides/first-week-walkthrough"],
  ])("%s goes to %s", (path, target) => {
    expect(guess(path)).toBe(target);
  });

  it("sends a known guide followed by a space and pasted text to that guide", () => {
    const question = encodeURIComponent("things-the-game-doesnt-tell-you 为什么黄色的生物不能卖");
    expect(guess(`/guides/${question}`)).toBe("/guides/things-the-game-doesnt-tell-you");
    expect(guess("/guides/cooking%20how%20do%20I%20cook")).toBe("/guides/cooking");
    expect(guess("/guides/cooking+how+do+I+cook")).toBe("/guides/cooking");
    expect(guess("/guides/home-upgrade%20and%20more")).toBe("/guides/house-upgrades");
    expect(guess("/guides/unknown-guide%20and%20more")).toBeNull();
  });

  it("sends a guide's own name and a guide under another section to the guide", () => {
    expect(guess("/seasons/season-of-snowfall")).toBe("/guides/season-of-snowfall");
    expect(guess("/guides/Season%20of%20Snowfall")).toBe("/guides/season-of-snowfall");
    expect(guess("/guides/%E7%83%B9%E9%A5%AA")).toBe("/guides/cooking");
  });

  it("only points at guides that exist", () => {
    const withoutGuides = buildLookup(ROWS.filter(([kind]) => kind !== "guide"));
    expect(guessTarget(withoutGuides, "/guides/housing")).toBeNull();
    for (const target of Object.values(GUIDE_ALIASES)) {
      expect(target).toMatch(/^[a-z0-9-]+$/);
    }
  });

  it("keeps an alias from shadowing a real guide of the same name", () => {
    const real = buildLookup([...ROWS, ["guide", "housing", { eng: "Housing" }]]);
    expect(guessTarget(real, "/guides/housing")?.href).toBe("/guides/house-upgrades");
    expect(guessTarget(real, "/guides/Housing%20")?.href).toBe("/guides/house-upgrades");
  });
});

describe("guessed entries", () => {
  it.each([
    ["/guides/cooking/recipes/%E8%A3%B9%E8%A3%B9%E8%99%BE%E7%82%B8%E9%B1%BC", "/recipes/wrapped-shrimp-fry"],
    ["/recipes/%E8%A3%B9%E8%A3%B9%E8%99%BE%E7%82%B8%E9%B1%BC", "/recipes/wrapped-shrimp-fry"],
    ["/recipes/%E7%95%AA%E8%8C%84%E7%82%B8%E9%B1%BC%E6%8A%AB%E8%90%A8", "/recipes/tomato-fish-pizza"],
    ["/recipes/%E8%BD%B0%E7%82%B8%E5%A4%A7%E8%8F%87%E8%82%89", "/recipes/bombed-mushroom-meat"],
    ["/neighbors/mian-duoli", "/neighbors/medowlyn"],
    ["/neighbors/rebeier", "/neighbors/rebella"],
    ["/neighbors/%E7%BB%B5%E6%9C%B5%E8%8E%89", "/neighbors/medowlyn"],
    ["/gallery/wood-scrap", "/items/wood-scrap"],
    ["/gallery/melon", "/items/melon"],
    ["/gallery/strawberry", "/gallery/strawberry-plant"],
    ["/gallery/Chute%20de%20bois", "/items/wood-scrap"],
    ["/items/glenn", "/neighbors/glenn"],
    ["/npcs/Medowlyn", "/neighbors/medowlyn"],
    ["/systems/wood-scrap", "/items/wood-scrap"],
  ])("%s goes to %s", (path, target) => {
    expect(guess(path)).toBe(target);
  });

  it("sends a craftable recipe to its furniture page address", () => {
    expect(guess("/gallery/old-chair-card")).toBe("/furniture/old-chair#craft");
  });

  it("matches names in any of the languages", () => {
    expect(guess("/neighbors/%E3%83%A1%E3%83%89%E3%82%A6%E3%83%AA%E3%83%B3")).toBe("/neighbors/medowlyn");
    expect(guess("/gallery/%E7%83%B9%E9%A5%AA")).toBe("/guides/cooking");
  });

  it("prefers the section asked for when the name also exists elsewhere", () => {
    expect(guess("/furniture/lantern")).toBe("/furniture/paper-lantern");
    expect(guess("/items/lantern-x")).toBeNull();
  });

  it("stays put when two different entries share the name", () => {
    expect(guess("/gallery/lantern")).toBeNull();
    expect(guess("/gallery/moon-koi-3")).toBeNull();
    expect(guess("/gallery/Moon%20Koi")).toBeNull();
  });

  it("does not redirect to the address it came from", () => {
    expect(guess("/gallery/moon-koi")).toBeNull();
    expect(guess("/items/wood-scrap")).toBeNull();
  });

  it("never reaches community pages or unknown kinds", () => {
    expect(guess("/gallery/community-note")).toBeNull();
    expect(guess("/gallery/odd")).toBeNull();
  });

  it("leaves the pages the app owns alone", () => {
    for (const path of ["/tools/wood-scrap", "/minicorner/wood-scrap", "/news/wood-scrap", "/account/wood-scrap"]) {
      expect(guess(path)).toBeNull();
    }
  });
});

describe("addresses that stay not found", () => {
  it.each([
    "/",
    "/guides",
    "/guides/",
    "/guides/nothing-like-it",
    "/guides/cooking/tree-fruit-party-1",
    "/gallery/zzzzzz",
    "/seasons/unknown-season",
    "/guides/%E0%A4%A",
    "/guides/%00",
    "/guides/..%2F..%2Fetc%2Fpasswd",
    "/guides/..",
    "//evil.com",
    "/guides/https://evil.com/housing%2F",
    "/guides/javascript:alert(1)",
    "/guides/<script>alert(1)</script>",
    "/guides/%20",
  ])("%s", (path) => {
    expect(guess(path)).toBeNull();
  });

  it("gives up on very long or very deep addresses without searching", () => {
    expect(guess(`/guides/${"housing".repeat(100)}`)).toBeNull();
    expect(guess(`/guides/housing${"%20more".repeat(80)}`)).toBeNull();
    expect(guess(`/guides${"/a".repeat(20)}/housing`)).toBeNull();
  });

  it("only ever answers with one of our own fixed paths", () => {
    const hostile = [
      "/guides/housing%0d%0aLocation:%20https://evil.com",
      "/guides/housing%5C%5Cevil.com",
      "/guides/%2F%2Fevil.com%2Fhousing",
      "/guides/housing%20https://evil.com",
      "/guides/https:%2F%2Fevil.com",
      "/gallery/wood-scrap%20//evil.com",
      "/%2F%2Fevil.com/wood-scrap%2F..",
    ];
    for (const path of hostile) {
      const href = guess(path);
      if (href) expect(href).toMatch(/^\/[a-z0-9-]+\/[a-z0-9-]+(#[a-z]+)?$/);
    }
  });

  it("keeps the alias lists pointing at lowercase slugs", () => {
    for (const slug of [...Object.values(NEIGHBOR_ALIASES), ...Object.values(GUIDE_ALIASES)]) {
      expect(slug).toBe(slug.toLowerCase());
    }
  });
});

describe("suggestions", () => {
  const names = (path: string, locale = "eng" as const) => suggestionsFor(lookup, path, locale).map((hit) => hit.name);

  it("offers the guide behind a deeper address", () => {
    expect(names("/guides/cooking/tree-fruit-party-1")[0]).toBe("Cooking: Chef Levels");
  });

  it("offers close names and typos, at most five", () => {
    expect(names("/gallery/wood-scarp")).toContain("Wood Scrap");
    expect(names("/gallery/moon")).toEqual(expect.arrayContaining(["Moon Koi"]));
    const many = buildLookup(
      Array.from({ length: 12 }, (_, index): NameRow => ["item", `star-thing-${index}`, { eng: `Star Thing ${index}` }]),
    );
    expect(suggestionsFor(many, "/items/star-thing", "eng")).toHaveLength(5);
  });

  it("names them in the visitor's language and matches Chinese by part of the name", () => {
    expect(names("/recipes/%E7%82%B8%E9%B1%BC", "chs" as never)).toEqual(
      expect.arrayContaining(["番茄炸鱼披萨", "裹裹虾炸鱼"]),
    );
    expect(names("/gallery/wood-scarp", "fra" as never)).toContain("Chute de bois");
  });

  it("offers nothing for an address that resembles nothing", () => {
    expect(names("/gallery/zzqxjv")).toEqual([]);
    expect(names("/guides/x")).toEqual([]);
    expect(names("/tools/wood-scrap")).toEqual([]);
    expect(names("/guides/%00%00")).toEqual([]);
  });

  it("links only to our own pages", () => {
    for (const hit of suggestionsFor(lookup, "/guides/cooking/recipes/moon", "eng")) {
      expect(hit.href).toMatch(/^\/[a-z0-9-]+\/[a-z0-9-]+(#[a-z]+)?$/);
    }
  });
});

describe("suggestion duplicates", () => {
  it("shows one link per page", () => {
    const rows: NameRow[] = [
      ["furniture", "old-chair", { eng: "Old Chair" }],
      ["recipe", "inspo-card-old-chair", { eng: "Old Chair Card" }],
    ];
    const hits = suggestionsFor(buildLookup(rows), "/furniture/old-chai", "eng");
    expect(hits.map((hit) => hit.href)).toEqual(["/furniture/old-chair"]);
  });
});

describe("suggestion work is bounded", () => {
  const crowd: NameRow[] = Array.from(
    { length: 6000 },
    (_, index): NameRow => ["item", `the-oak-${index}`, { eng: `The Oak ${index} Sea Ing Ion`, chs: `橡树 ${index} 海` }],
  );
  const big = buildLookup(crowd);

  it("visits only a capped number of entries however crafted the address", () => {
    const words = Array.from({ length: 40 }, () => "the-oak-sea-ing-ion").join("-");
    const crafted = `/gallery/${words}/${words}/${words}/${words}/${words}`;
    for (const path of [crafted, "/gallery/the", "/gallery/oak-sea", "/gallery/%E6%A9%A1%E6%A0%91", "/gallery/zz/the/oak/sea/ing"]) {
      const stats = { visited: 0 };
      const found = suggestionsFor(big, path, "chs", 5, stats);
      expect(stats.visited).toBeLessThanOrEqual(MAX_VISITED);
      expect(found.length).toBeLessThanOrEqual(5);
    }
  });

  it("looks at far fewer entries than exist for a specific address", () => {
    const stats = { visited: 0 };
    const found = suggestionsFor(big, "/items/the-oak-4242", "eng", 5, stats);
    expect(found[0].slug).toBe("the-oak-4242");
    expect(stats.visited).toBeLessThan(crowd.length / 10);
  });

  it("splits the budget so a later segment is still searched", () => {
    const rows: NameRow[] = [...crowd, ["recipe", "fried-fish", { eng: "Fried Fish", chs: "炸鱼" }]];
    const many = buildLookup(rows);
    const hits = suggestionsFor(many, "/guides/the-oak-sea/%E7%82%B8%E9%B1%BC", "chs").map((hit) => hit.slug);
    expect(hits).toContain("fried-fish");
  });

  it("shows only the listed pages that exist in the lookup", () => {
    const shown = suggestionsAt(lookup, ["guides/cooking", "guides/missing", "items/wood-scrap", "garbage"], "eng");
    expect(shown.map((hit) => hit.slug)).toEqual(["cooking", "wood-scrap"]);
    expect(suggestionsAt(lookup, Array.from({ length: 30 }, () => "guides/cooking"), "eng", 5)).toHaveLength(5);
  });
});
