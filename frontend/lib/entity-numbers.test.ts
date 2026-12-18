import { describe, expect, it } from "vitest";
import { entityNumbers } from "./entity-numbers";

describe("entity numbers", () => {
  it("reads the item ID from the entity id and the collection number", () => {
    expect(entityNumbers({ id: "clothing.60377", catalogNo: 71 })).toEqual({ itemId: "60377", collectionNo: 71 });
  });

  it("takes the number only when everything after the first dot is digits", () => {
    expect(entityNumbers({ id: "item.60.377", catalogNo: 3 }).itemId).toBeNull();
    expect(entityNumbers({ id: "item.60377a" }).itemId).toBeNull();
    expect(entityNumbers({ id: 5 as unknown as string }).itemId).toBeNull();
  });

  it("hides what is missing", () => {
    expect(entityNumbers({ id: "guide.welcome", catalogNo: 0 })).toEqual({ itemId: null, collectionNo: null });
    expect(entityNumbers({ id: "furniture.1965" })).toEqual({ itemId: "1965", collectionNo: null });
  });
});
