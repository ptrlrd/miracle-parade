import { describe, expect, it } from "vitest";
import { shortSource } from "./source-names";

describe("short source names", () => {
  it("shortens the long names the game uses and keeps who gives the piece", () => {
    expect(shortSource("Hexia Starsea Voyage Surprise Chest")).toEqual({ key: "hexiaChest" });
    expect(shortSource("Medowlyn's Special Activity")).toEqual({ key: "activity", neighbor: "Medowlyn" });
    expect(shortSource("Gift from Heyu")).toEqual({ key: "gift", neighbor: "Heyu" });
  });

  it("leaves a source it does not know to its full name", () => {
    expect(shortSource("A brand new event")).toBeNull();
    expect(shortSource(undefined)).toBeNull();
  });
});
