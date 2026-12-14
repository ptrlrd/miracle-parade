import { describe, expect, it } from "vitest";
import { disallowedPaths } from "./robots";

describe("robots", () => {
  it("keeps every language's edit and account pages out of crawls", () => {
    const paths = disallowedPaths();
    expect(paths).toContain("/contribute");
    expect(paths).toContain("/jpn/contribute");
    expect(paths).toContain("/kor/account");
    expect(paths).toContain("/tur/tools/questions/");
    expect(paths).not.toContain("/eng/contribute");
    expect(paths.some((path) => path.includes("*"))).toBe(false);
  });
});
