import { describe, expect, it } from "vitest";
import { scriptLang } from "./text-lang";

describe("scriptLang", () => {
  it("names Japanese from kana and Korean from Hangul", () => {
    expect(scriptLang("ミルク")).toBe("ja");
    expect(scriptLang("ひなた 直")).toBe("ja");
    expect(scriptLang("달빛")).toBe("ko");
  });

  it("leaves Han-only and Latin text to the page", () => {
    expect(scriptLang("直骨今")).toBeUndefined();
    expect(scriptLang("Moon")).toBeUndefined();
    expect(scriptLang("")).toBeUndefined();
  });
});
