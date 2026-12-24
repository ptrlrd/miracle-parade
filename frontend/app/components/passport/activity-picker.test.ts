import { describe, expect, it } from "vitest";
import { nextActivities } from "./ActivityPicker";

describe("nextActivities", () => {
  it("adds picks in the order they were tapped", () => {
    expect(nextActivities(nextActivities([], "fishing"), "cooking")).toEqual(["fishing", "cooking"]);
  });

  it("removes a picked one and keeps the order of the rest", () => {
    expect(nextActivities(["fishing", "cooking", "farming"], "cooking")).toEqual(["fishing", "farming"]);
  });

  it("ignores a fourth pick", () => {
    expect(nextActivities(["fishing", "cooking", "farming"], "outfits")).toEqual(["fishing", "cooking", "farming"]);
  });

  it("puts a re-picked one last, which is how a pick is moved", () => {
    expect(nextActivities(nextActivities(["fishing", "cooking"], "fishing"), "fishing")).toEqual(["cooking", "fishing"]);
  });
});
