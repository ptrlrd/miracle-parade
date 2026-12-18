import { describe, expect, it } from "vitest";
import { needSequence } from "./need-sequence";

const flower = { label: "Flower" };
const fruit = { label: "Fruit" };
const herb = { label: "Herb" };

describe("need sequence", () => {
  it("puts the spoken or between alternatives, not after them", () => {
    expect(needSequence([flower, fruit])).toEqual([
      { type: "part", part: flower },
      { type: "either" },
      { type: "part", part: fruit },
    ]);
  });

  it("places one separator before every alternative after the first", () => {
    expect(needSequence([flower, fruit, herb]).map((token) => token.type)).toEqual([
      "part",
      "either",
      "part",
      "either",
      "part",
    ]);
  });

  it("has no separator for a single part or none", () => {
    expect(needSequence([flower]).map((token) => token.type)).toEqual(["part"]);
    expect(needSequence([])).toEqual([]);
  });
});
