import { describe, expect, it } from "vitest";
import {
  EMPTY_POST,
  checkPost,
  cleanHttpsLink,
  cleanPostCode,
  draftOfPost,
  endDateFits,
  isPostKind,
} from "./code-post";

const TODAY = "2026-12-09";

describe("post codes and links", () => {
  it("takes codes of letters, digits and dashes", () => {
    expect(cleanPostCode("  BP-7Q2K-99 ")).toBe("BP-7Q2K-99");
    expect(cleanPostCode("abcd")).toBe("abcd");
    for (const bad of ["", "abc", "A".repeat(41), "AB CD", "-ABC", "<b>ABCD</b>"]) {
      expect(cleanPostCode(bad), bad).toBeNull();
    }
  });

  it("takes only plain https links", () => {
    expect(cleanHttpsLink(" https://example.com/invite/abc?x=1 ")).toBe(
      "https://example.com/invite/abc?x=1",
    );
    for (const bad of [
      "",
      "http://example.com/x",
      "javascript:alert(1)",
      "//example.com/x",
      "example.com/x",
      "https://",
      "https://localhost/x",
      "https://user:pass@example.com/x",
      "https://example.com:8443/x",
      "https://exa mple.com/x",
      'https://example.com/"><script>',
      "https://exаmple.com/x",
      `https://example.com/${"a".repeat(200)}`,
    ]) {
      expect(cleanHttpsLink(bad), bad).toBeNull();
    }
  });

  it("keeps end dates from today to ninety days ahead", () => {
    expect(endDateFits("2026-12-09", TODAY)).toBe(true);
    expect(endDateFits("2027-03-09", TODAY)).toBe(true);
    expect(endDateFits("2027-03-10", TODAY)).toBe(false);
    expect(endDateFits("2026-12-08", TODAY)).toBe(false);
    expect(endDateFits("soon", TODAY)).toBe(false);
  });

  it("knows the kinds", () => {
    expect(isPostKind("team")).toBe(true);
    expect(isPostKind("poem")).toBe(false);
  });
});

describe("checking a post", () => {
  it("checks a blueprint code", () => {
    const draft = { ...EMPTY_POST, title: "  Cozy  koi pond ", code: " BP-7Q2K-99 ", note: " small yard " };
    expect(checkPost("blueprint", draft, TODAY)).toEqual({
      ok: true,
      post: {
        kind: "blueprint",
        title: "Cozy koi pond",
        code: "BP-7Q2K-99",
        link: "",
        server: "",
        starCode: "",
        note: "small yard",
        endsOn: null,
      },
    });
    expect(checkPost("blueprint", { ...draft, title: " " }, TODAY)).toMatchObject({ field: "title", error: "title" });
    expect(checkPost("blueprint", { ...draft, title: "t".repeat(61) }, TODAY)).toMatchObject({
      field: "title",
      error: "titleLong",
    });
    expect(checkPost("blueprint", { ...draft, title: "see www.example.com" }, TODAY)).toMatchObject({
      field: "title",
      error: "link",
    });
    expect(checkPost("blueprint", { ...draft, code: "ab" }, TODAY)).toMatchObject({ field: "code", error: "postCode" });
    expect(checkPost("blueprint", { ...draft, note: "@mochi" }, TODAY)).toMatchObject({ field: "note", error: "mention" });
  });

  it("checks an event invite as a link or a code", () => {
    const draft = { ...EMPTY_POST, title: "Lantern night", invite: "https://example.com/i/abc" };
    expect(checkPost("event", draft, TODAY)).toMatchObject({
      ok: true,
      post: { link: "https://example.com/i/abc", code: "", endsOn: null },
    });
    expect(checkPost("event", { ...draft, invite: "PARTY-2026", endsOn: "2026-12-12" }, TODAY)).toMatchObject({
      ok: true,
      post: { link: "", code: "PARTY-2026", endsOn: "2026-12-12" },
    });
    expect(checkPost("event", { ...draft, invite: "http://example.com" }, TODAY)).toMatchObject({
      field: "invite",
      error: "invite",
    });
    expect(checkPost("event", { ...draft, invite: "" }, TODAY)).toMatchObject({ field: "invite" });
    expect(checkPost("event", { ...draft, endsOn: "2026-12-01" }, TODAY)).toMatchObject({ field: "endsOn", error: "date" });
  });

  it("checks a team-up post", () => {
    const draft = { ...EMPTY_POST, title: "Reef fishing", server: "europe", starCode: "abcd-1234" };
    expect(checkPost("team", draft, TODAY)).toMatchObject({
      ok: true,
      post: { server: "europe", starCode: "ABCD-1234", code: "", link: "" },
    });
    expect(checkPost("team", { ...draft, server: "" }, TODAY)).toMatchObject({ field: "server", error: "server" });
    expect(checkPost("team", { ...draft, starCode: "abc" }, TODAY)).toMatchObject({ field: "starCode", error: "code" });
  });

  it("turns a saved post back into a draft", () => {
    const saved = { title: "Lantern night", code: "", link: "https://example.com/i", server: "", starCode: "", note: "", endsOn: null };
    expect(draftOfPost(saved)).toMatchObject({ invite: "https://example.com/i", code: "", endsOn: "" });
    expect(draftOfPost({ ...saved, link: "", code: "PARTY-1", endsOn: "2026-12-12" })).toMatchObject({
      invite: "PARTY-1",
      code: "PARTY-1",
      endsOn: "2026-12-12",
    });
  });
});
