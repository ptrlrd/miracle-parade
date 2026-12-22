import { describe, expect, it } from "vitest";
import { canonicalSearch, parseState, serializeState } from "./state";
import type { BrowseConfig } from "./types";

const config = {
  segment: "gallery",
  noun: "entries",
  searchPlaceholder: "",
  primary: [],
  facets: [
    {
      key: "planet",
      label: "Where",
      options: [
        { value: "hexia", label: "Hexia", aliases: ["planetoid.hexia"] },
        { value: "taffeh", label: "Taffeh", aliases: ["planetoid.tafa"] },
      ],
    },
    { key: "rarity", label: "Rarity", options: [{ value: "1", label: "1" }] },
  ],
  sorts: [{ key: "catalog", label: "Catalog", field: "catalog", dir: "asc" }],
  labels: {},
  layout: "plates",
  plate: [],
  preview: { tags: [], facts: [] },
  columns: [],
} as unknown as BrowseConfig;

describe("planet filter address", () => {
  it("reads the internal id as the readable value", () => {
    expect(parseState("planet=planetoid.tafa", config).facets.planet).toEqual(["taffeh"]);
    expect(parseState("planet=taffeh", config).facets.planet).toEqual(["taffeh"]);
  });

  it("writes the readable value only", () => {
    expect(serializeState(parseState("planet=planetoid.tafa", config), config)).toBe("planet=taffeh");
  });

  it("rewrites the id to the slug and keeps every other parameter", () => {
    expect(canonicalSearch("rarity=1&planet=planetoid.tafa&utm=a", config)).toBe("rarity=1&planet=taffeh&utm=a");
  });

  it("is idempotent and leaves an already readable address untouched", () => {
    const once = canonicalSearch("planet=planetoid.hexia&planet=hexia&planet=planetoid.tafa", config);
    expect(once).toBe("planet=hexia&planet=taffeh");
    expect(canonicalSearch(once, config)).toBe(once);
    expect(canonicalSearch("planet=taffeh&rarity=1", config)).toBe("planet=taffeh&rarity=1");
    expect(canonicalSearch("", config)).toBe("");
  });
});
