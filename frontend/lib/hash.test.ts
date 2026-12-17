import { describe, expect, it } from "vitest";
import { hashOf } from "./hash";

describe("hashOf", () => {
  it("strips the leading hash", () => {
    expect(hashOf("#admin")).toBe("admin");
    expect(hashOf("")).toBe("");
    expect(hashOf("#")).toBe("");
  });
  it("decodes and survives malformed input", () => {
    expect(hashOf("#a%20b")).toBe("a b");
    expect(hashOf("#%E0%A4%A")).toBe("");
  });
});
