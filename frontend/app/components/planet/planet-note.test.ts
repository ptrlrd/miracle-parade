import { describe, expect, it } from "vitest";
import { noteMode, planetSearch, type NotePlanet } from "./planet-note";

const planets: NotePlanet[] = [
  { id: "planetoid.hexia", slug: "hexia", name: "Hexia" },
  { id: "planetoid.tafa", slug: "taffeh", name: "Taffeh" },
];

describe("noteMode", () => {
  it("asks a visitor with no choice and no planet filter", () => {
    expect(noteMode(planets, "", false, [])).toBe("pick");
  });

  it("stops asking once a planet is in the address, by slug or by old id", () => {
    expect(noteMode(planets, "", false, ["taffeh"])).toBe("none");
    expect(noteMode(planets, "", false, ["planetoid.tafa"])).toBe("none");
  });

  it("stays quiet when dismissed or when there is nothing to offer", () => {
    expect(noteMode(planets, "", true, [])).toBe("none");
    expect(noteMode([], "", false, [])).toBe("none");
  });

  it("offers the saved planet until it is the filter, then switches cleanly", () => {
    expect(noteMode(planets, "planetoid.tafa", false, [])).toBe("mine");
    expect(noteMode(planets, "planetoid.tafa", false, ["hexia"])).toBe("mine");
    expect(noteMode(planets, "planetoid.tafa", false, ["taffeh"])).toBe("none");
  });
});

describe("planetSearch", () => {
  it("replaces the planet and keeps other filters", () => {
    expect(planetSearch("rarity=3&planet=hexia", "taffeh")).toBe("rarity=3&planet=taffeh");
    expect(planetSearch("", "taffeh")).toBe("planet=taffeh");
  });
});
