import { describe, expect, it } from "vitest";
import { known } from "./known-facts";

describe("known facts", () => {
  it("keeps a fact that has a value", () => {
    expect(known({ game: 12, value: 12 }, "row")).toEqual(["row"]);
  });

  it("keeps a fact whose value is zero or false", () => {
    expect(known({ game: 0, value: 0 }, "row")).toEqual(["row"]);
    expect(known({ game: false, value: false }, "row")).toEqual(["row"]);
  });

  it("leaves out a fact with no value", () => {
    expect(known({ game: null, value: null }, "row")).toEqual([]);
  });
});
