import { describe, expect, it } from "vitest";
import { isInternalPage, sameSitePath, signInPath, switcherPath, withoutLocale } from "@/lib/visible-path";

describe("internal pages", () => {
  it("knows the pages that only stand in for a missing address", () => {
    for (const path of ["/not-found", "/not-found/similar", "/chs/not-found/similar", "/eng/not-found", "/fra/unavailable"]) {
      expect(isInternalPage(path)).toBe(true);
    }
    for (const path of ["/guides/not-found", "/not-found-guide", "/chs/guides", "/"]) expect(isInternalPage(path)).toBe(false);
  });
});

describe("the language switcher on a missing address", () => {
  it("uses the address the visitor asked for, without its language", () => {
    expect(switcherPath("/not-found/similar", "/chs/guides/cooking/tree-fruit-party-1")).toBe("/guides/cooking/tree-fruit-party-1");
    expect(switcherPath("/not-found", "/guides/housing")).toBe("/guides/housing");
    expect(switcherPath("/not-found", "/fra/recipes/%E7%82%B8%E9%B1%BC")).toBe("/recipes/%E7%82%B8%E9%B1%BC");
  });

  it("falls back to the home page when the address is unusable", () => {
    for (const actual of ["", "//evil.com/x", "https://evil.com", "/a\\b", "/a\nb", `/${"a".repeat(400)}`, "/chs/not-found/similar", "javascript:1"]) {
      expect(switcherPath("/not-found/similar", actual)).toBe("/");
    }
  });

  it("leaves real pages alone", () => {
    expect(switcherPath("/guides/cooking", "/guides/cooking")).toBe("/guides/cooking");
    expect(switcherPath("/", "/")).toBe("/");
    expect(switcherPath("/", "/chs")).toBe("/");
    expect(switcherPath("/guides/cooking", "/chs/guides/other")).toBe("/guides/cooking");
  });

  it("follows the address when the browser reports only the language home for it", () => {
    expect(switcherPath("/", "/chs/guides/cooking/x")).toBe("/guides/cooking/x");
    expect(switcherPath("/", "//evil.com")).toBe("/");
  });
});

describe("the sign-in return address on a missing address", () => {
  it("returns to the address asked for, with its language", () => {
    expect(signInPath("/chs/not-found/similar", "/chs/guides/cooking/x")).toBe("/chs/guides/cooking/x");
    expect(signInPath("/eng/not-found", "/guides/housing")).toBe("/guides/housing");
  });

  it("falls back to the home page of the language", () => {
    expect(signInPath("/chs/not-found/similar", "")).toBe("/chs");
    expect(signInPath("/eng/not-found/similar", "//evil.com")).toBe("/");
    expect(signInPath("/fra/not-found", "https://evil.com")).toBe("/fra");
  });

  it("leaves real pages alone", () => {
    expect(signInPath("/chs/guides/cooking", "/chs/guides/cooking")).toBe("/chs/guides/cooking");
    expect(signInPath("/chs", "/chs")).toBe("/chs");
    expect(signInPath("/chs/guides/cooking", "/chs/guides/other")).toBe("/chs/guides/cooking");
  });

  it("follows the address when the browser reports only the language home for it", () => {
    expect(signInPath("/chs", "/chs/guides/cooking/x")).toBe("/chs/guides/cooking/x");
    expect(signInPath("/", "/guides/housing")).toBe("/guides/housing");
    expect(signInPath("/chs", "https://evil.com")).toBe("/chs");
  });
});

describe("same-site paths", () => {
  it("accepts only plain paths on this site", () => {
    expect(sameSitePath("/guides/x?y=1")).toBe("/guides/x?y=1");
    expect(sameSitePath("guides")).toBeNull();
    expect(sameSitePath("//x")).toBeNull();
  });

  it("strips only a real language prefix", () => {
    expect(withoutLocale("/chs/guides/x")).toBe("/guides/x");
    expect(withoutLocale("/chs")).toBe("/");
    expect(withoutLocale("/guides/x")).toBe("/guides/x");
  });
});
