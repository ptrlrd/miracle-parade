import { describe, expect, it } from "vitest";
import {
  checkFriendCard,
  cleanStarCode,
  looksLikeLink,
  textLength,
  tidyText,
  type FriendCardDraft,
} from "./friend-card";

const DRAFT: FriendCardDraft = {
  starCode: " abcd-1234 ",
  name: "  Mochi ",
  server: "europe",
  galaxy: "hexia",
  note: "Open most evenings,\tcome pick peaches",
  languages: ["eng", "eng", "fra"],
  lookingFor: ["trade"],
  playTime: "evenings",
  adult: false,
};

function refusal(changes: Partial<FriendCardDraft>) {
  const result = checkFriendCard({ ...DRAFT, ...changes });
  return result.ok ? null : `${result.field}:${result.error}`;
}

describe("friend card", () => {
  it("tidies a good card", () => {
    expect(checkFriendCard(DRAFT)).toEqual({
      ok: true,
      card: {
        starCode: "ABCD-1234",
        name: "Mochi",
        server: "europe",
        galaxy: "hexia",
        note: "Open most evenings, come pick peaches",
        languages: ["eng", "fra"],
        lookingFor: ["trade"],
        playTime: "evenings",
        adult: false,
      },
    });
    expect(refusal({ name: "", note: "" })).toBeNull();
  });

  it("accepts only conservative Star Codes", () => {
    expect(cleanStarCode("ab12")).toBe("AB12");
    expect(cleanStarCode("A".repeat(24))).toBe("A".repeat(24));
    for (const bad of ["", "abc", "A".repeat(25), "ABCD 1234", "----", "-ABCD", "AB_CD", "<b>ABCD</b>", "ＡＢＣＤ"]) {
      expect(cleanStarCode(bad)).toBeNull();
    }
    expect(refusal({ starCode: "abc" })).toBe("starCode:code");
  });

  it("needs a server and a galaxy", () => {
    expect(refusal({ server: "" })).toBe("server:server");
    expect(refusal({ server: "moon" })).toBe("server:server");
    expect(refusal({ galaxy: "" })).toBe("galaxy:galaxy");
  });

  it("keeps the extra details to the fixed lists", () => {
    expect(refusal({ languages: ["eng", "fra", "deu", "jpn"] })).toBe("languages:languages");
    expect(refusal({ languages: ["xx"] })).toBe("languages:languages");
    expect(refusal({ lookingFor: ["trade", "visit", "shop", "water", "quiet"] })).toBe("lookingFor:lookingFor");
    expect(refusal({ lookingFor: ["pizza"] })).toBe("lookingFor:lookingFor");
    expect(refusal({ playTime: "noon" })).toBe("playTime:playTime");
    expect(refusal({ languages: [], lookingFor: [], playTime: "" })).toBeNull();
  });

  it("counts characters, not code units", () => {
    expect(textLength("🍑🍑")).toBe(2);
    expect(refusal({ name: "é".repeat(20) })).toBeNull();
    expect(refusal({ name: "é".repeat(21) })).toBe("name:nameLong");
    expect(refusal({ note: "n".repeat(120) })).toBeNull();
    expect(refusal({ note: "n".repeat(121) })).toBe("note:noteLong");
  });

  it("refuses links and web addresses", () => {
    for (const bad of [
      "join https://example.com now",
      "see www.example.com",
      "my site is example.com",
      "cheap gems at shop.example.xyz/deal",
      "DISCORD.GG/abcdef",
      "find me on example．com",
      "ftp://files",
    ]) {
      expect(refusal({ note: bad })).toBe("note:link");
    }
    expect(refusal({ name: "mochi.gg" })).toBe("name:link");
    expect(looksLikeLink("Hi. Come over any time, I have 3.5 stars... and peaches!")).toBe(false);
    expect(looksLikeLink("New here. Me too")).toBe(false);
  });

  it("refuses mentions and hidden characters", () => {
    expect(refusal({ note: "add @mochi on discord" })).toBe("note:mention");
    expect(refusal({ name: "＠mochi" })).toBe("name:mention");
    expect(refusal({ note: "hidden\u202etext" })).toBe("note:characters");
    expect(refusal({ note: "bell\u0007" })).toBe("note:characters");
    expect(refusal({ name: "zero\u200bwidth" })).toBe("name:characters");
    expect(refusal({ name: "join\u200der" })).toBe("name:characters");
    expect(refusal({ note: "za\u0301\u0302\u0303lgo" })).toBe("note:characters");
    expect(refusal({ note: "visit mochi\u3002com" })).toBe("note:link");
  });

  it("collapses line breaks and runs of spaces", () => {
    expect(tidyText("  a \n b\t\tc  ")).toBe("a b c");
  });
});
