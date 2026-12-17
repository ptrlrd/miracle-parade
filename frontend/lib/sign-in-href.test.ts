import { describe, expect, it } from "vitest";
import { signInHref, signInHrefAt } from "./editor-api";

function nextOf(href: string): string | null {
  return new URL(href, "https://site.test").searchParams.get("next");
}

describe("signInHrefAt", () => {
  it("carries the path and the whole query as one next value", () => {
    const href = signInHrefAt({ pathname: "/fra/tools/outfit-studio", search: "?wear=11.60&from=creator%3Apeter_1&pose=wave" });
    expect(href.startsWith("/api/auth/login?next=")).toBe(true);
    expect(href).not.toContain("&pose");
    expect(nextOf(href)).toBe("/fra/tools/outfit-studio?wear=11.60&from=creator%3Apeter_1&pose=wave");
  });

  it("matches the plain form when there is no query", () => {
    expect(signInHrefAt({ pathname: "/tools/outfit-studio", search: "" })).toBe(signInHref("/tools/outfit-studio"));
  });
});
