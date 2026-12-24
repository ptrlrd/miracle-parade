import { describe, expect, it } from "vitest";
import { returnFromSearch, studioReturn, withReturn } from "./studio-return";

describe("studioReturn", () => {
  it("maps each fixed key to a path and label", () => {
    expect(studioReturn("account")).toEqual({ key: "account", path: "/account#character", label: "account" });
    expect(studioReturn("passport")?.path).toBe("/tools/passport#passport-card");
    expect(studioReturn("profile")?.path).toBe("/minicorner/saved");
    expect(studioReturn("post")?.path).toBe("/minicorner/outfits/share");
  });

  it("maps slug keys", () => {
    expect(studioReturn("set:sweet-dreams")).toEqual({
      key: "set:sweet-dreams",
      path: "/outfit-sets/sweet-dreams",
      label: "set",
    });
    expect(studioReturn("clothing:red-hat")?.path).toBe("/clothing/red-hat");
    expect(studioReturn("call:spring-1")?.path).toBe("/starsea-call/spring-1");
  });

  it("maps a creator handle with the handle rule", () => {
    expect(studioReturn("creator:peter_1")).toEqual({
      key: "creator:peter_1",
      path: "/minicorner/creators/peter_1",
      label: "creator",
    });
    for (const bad of ["creator:", "creator:ab", "creator:Peter", "creator:a/b", "creator:../x", "creator:" + "a".repeat(21)]) {
      expect(studioReturn(bad)).toBeNull();
    }
  });

  it("ignores unknown keys and arbitrary paths", () => {
    for (const bad of [
      "",
      null,
      undefined,
      "home",
      "https://evil.example",
      "//evil.example",
      "/account",
      "set:",
      "set:../../x",
      "set:a/b",
      "set:a?b",
      "set:UP",
      "set:a:b",
      "other:slug",
      "toString",
      "constructor",
      "__proto__",
    ]) {
      expect(studioReturn(bad)).toBeNull();
    }
  });

  it("reads the key from a search string", () => {
    expect(returnFromSearch("?l=abc&from=account")?.key).toBe("account");
    expect(returnFromSearch("?from=nope")).toBeNull();
    expect(returnFromSearch("")).toBeNull();
  });
});

describe("withReturn", () => {
  it("appends the key to a bare path, a query and a search", () => {
    expect(withReturn("/tools/outfit-studio", "account")).toBe("/tools/outfit-studio?from=account");
    expect(withReturn("/tools/outfit-studio?l=x", "set:a-b")).toBe("/tools/outfit-studio?l=x&from=set%3Aa-b");
    expect(withReturn("", "post")).toBe("?from=post");
  });

  it("leaves the link alone for a key it does not know", () => {
    expect(withReturn("/tools/outfit-studio", "https://x.y")).toBe("/tools/outfit-studio");
    expect(withReturn("/tools/outfit-studio", null)).toBe("/tools/outfit-studio");
  });
});
