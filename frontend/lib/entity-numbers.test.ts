import { describe, expect, it } from "vitest";
import { entityNumbers } from "./entity-numbers";

describe("entity numbers", () => {
  it("reads the item ID from the entity id and the collection number", () => {
    expect(entityNumbers({ id: "clothing.60377", catalogNo: 71 })).toEqual({ itemId: "60377", collectionNo: 71 });
  });

  it("hides what is missing", () => {
    expect(entityNumbers({ id: "guide.welcome", catalogNo: 0 })).toEqual({ itemId: null, collectionNo: null });
    expect(entityNumbers({ id: "furniture.1965" })).toEqual({ itemId: "1965", collectionNo: null });
  });
});
