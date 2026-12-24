// @ts-expect-error next ships this compiled module without type declarations
import { match, compile } from "next/dist/compiled/path-to-regexp";
import { describe, expect, it } from "vitest";
import { guessedRules } from "@/lib/guessed-routes";
import { retiredRules } from "@/lib/retired-rules";

function redirectFor(url: string): string | null {
  for (const rule of guessedRules()) {
    const hit = match(rule.source)(url);
    if (hit) return compile(rule.destination)(hit.params as Record<string, string | string[]>);
  }
  return null;
}

describe("guessed data addresses", () => {
  it("sends a data table address to its page, with or without .json", () => {
    expect(redirectFor("/data/furniture")).toBe("/furniture");
    expect(redirectFor("/data/furniture.json")).toBe("/furniture");
    expect(redirectFor("/data/cooking.json")).toBe("/recipes");
    expect(redirectFor("/chs/data/furniture.json")).toBe("/chs/furniture");
    expect(redirectFor("/eng/data/clothing")).toBe("/clothing");
  });

  it("leaves unknown tables and other addresses alone", () => {
    expect(redirectFor("/data/nothing-here")).toBeNull();
    expect(redirectFor("/data/furniture/extra")).toBeNull();
    expect(redirectFor("/furniture")).toBeNull();
  });

  it("does not repeat a plain address the retired tables already move", () => {
    const own = guessedRules().map((rule) => rule.source);
    const retired = new Set(retiredRules().map((rule) => rule.source));
    expect(own.filter((source) => retired.has(source))).toEqual([]);
  });
});
