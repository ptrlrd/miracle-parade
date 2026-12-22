import { describe, expect, it } from "vitest";
import { keepClosingQuote } from "./closing-quote";

describe("keepClosingQuote", () => {
  it("joins a closing quote to the last word", () => {
    expect(keepClosingQuote("\u201eSternenlicht\u201c")).toBe("\u201eSternenlicht\u2060\u201c");
  });

  it("leaves names without a closing quote alone", () => {
    expect(keepClosingQuote("Sternenlicht")).toBe("Sternenlicht");
  });
});
