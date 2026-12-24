import { describe, expect, it } from "vitest";
import { isServer } from "./daily-reset";
import {
  checkFriendCard,
  STAR_CODE_EXAMPLE,
  STAR_CODE_PREFIXES,
  cleanStarCode,
  retargetStarCode,
  starCodeError,
  starCodeServer,
  starCodeTail,
  typeStarCode,
  editStarCode,
  splitStarCode,
  looksLikeLink,
  textLength,
  tidyText,
  type FriendCardDraft,
} from "./friend-card";

const DRAFT: FriendCardDraft = {
  starCode: " eur-abcd1234 ",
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
        starCode: "EUR-ABCD1234",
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

  it.each([
    ["america", "USA-AB12CD34"],
    ["europe", "EUR-AB12CD34"],
    ["asia", "ASIA-AB12CD34"],
    ["tw", "THM-AB12CD34"],
  ] as const)("takes the %s prefix", (server, code) => {
    expect(STAR_CODE_PREFIXES[server]).toBe(code.split("-")[0]);
    expect(cleanStarCode(code, server)).toBe(code);
    expect(cleanStarCode(code.toLowerCase(), server)).toBe(code);
    expect(cleanStarCode(` ${code} `)).toBe(code);
    expect(starCodeServer(code)).toBe(server);
  });

  it("takes the owner's real example, digits only after the prefix", () => {
    expect(cleanStarCode("USA-1234567908", "america")).toBe("USA-1234567908");
    expect(cleanStarCode("usa-1234567908")).toBe("USA-1234567908");
    expect(STAR_CODE_EXAMPLE).toBe("USA-1234567908");
  });

  it("refuses everything else", () => {
    for (const bad of [
      "",
      "abc",
      "600123456",
      "ASIAAB12CD34",
      "ASIA AB12CD34",
      "ABCD-AB12CD34",
      "USA-AB12C",
      "USA-AB12CD34EFG",
      "USA--AB12CD34",
      "USA-AB_12CD34",
      "<b>USA</b>",
      "ＵＳＡ-AB12CD34",
    ]) {
      expect(cleanStarCode(bad)).toBeNull();
    }
    expect(cleanStarCode("EUR-ABCDEF")).toBe("EUR-ABCDEF");
    expect(cleanStarCode("EUR-ABCDEF1234")).toBe("EUR-ABCDEF1234");
    expect(cleanStarCode("EUR-ABCDEF12345")).toBeNull();
  });

  it("refuses a prefix of another server", () => {
    expect(cleanStarCode("USA-AB12CD34", "europe")).toBeNull();
    expect(starCodeError("USA-AB12CD34", "europe")).toBe("codeServer");
    expect(starCodeError("600123456", "europe")).toBe("code");
    expect(starCodeError("EUR-AB12CD34", "europe")).toBeNull();
    expect(refusal({ starCode: "abc" })).toBe("starCode:code");
    expect(refusal({ starCode: "ASIA-AB12CD34" })).toBe("starCode:codeServer");
  });

  it("lets an unchanged stored code through", () => {
    expect(cleanStarCode(" old-planet ", "asia", "OLD-PLANET")).toBe("OLD-PLANET");
    expect(cleanStarCode("OLD-PLANET2", "asia", "OLD-PLANET")).toBeNull();
    expect(checkFriendCard({ ...DRAFT, starCode: "OLD-PLANET" }, "old-planet").ok).toBe(true);
    expect(checkFriendCard({ ...DRAFT, starCode: "OLD-PLANET" }).ok).toBe(false);
  });

  it("builds a code from typing next to a server", () => {
    expect(typeStarCode("ab12cd34", "asia")).toEqual({ code: "ASIA-AB12CD34", server: null });
    expect(typeStarCode("ab 12-cd34", "asia")).toEqual({ code: "ASIA-AB12CD34", server: null });
    expect(typeStarCode("", "asia")).toEqual({ code: "", server: null });
    expect(typeStarCode("usa-1234567908", "asia")).toEqual({ code: "USA-1234567908", server: "america" });
    expect(typeStarCode("thm-", "asia")).toEqual({ code: "", server: "tw" });
    expect(typeStarCode("abcdefghijklmnop", "europe").code).toBe("EUR-ABCDEFGHIJ");
    expect(typeStarCode("600123456", "")).toEqual({ code: "600123456", server: null });
    expect(typeStarCode("old-planet", "asia", true)).toEqual({ code: "OLD-PLANET", server: null });
  });

  it("reads a pasted or fully typed star code", () => {
    const full = { code: "USA-1234567890", server: "america" };
    expect(typeStarCode("USA-1234567890", "")).toEqual(full);
    expect(typeStarCode("USA1234567890", "")).toEqual(full);
    expect(typeStarCode("usa-1234567890", "")).toEqual(full);
    expect(typeStarCode("usa1234567890", "")).toEqual(full);
    expect(typeStarCode("USA-1234567890", "america")).toEqual(full);
    expect(typeStarCode("USA1234567890", "america")).toEqual(full);
    expect(typeStarCode("EUR-ABCD1234", "america")).toEqual({ code: "EUR-ABCD1234", server: "europe" });
    expect(typeStarCode("THM1234567", "")).toEqual({ code: "THM-1234567", server: "tw" });
    expect(typeStarCode("USA-12345678901234", "")).toEqual(full);
    expect(typeStarCode("XYZ-1234567890", "")).toEqual({ code: "XYZ-1234567890", server: null });
    expect(typeStarCode("XYZ-1234567890", "america")).toEqual({ code: "XYZ-1234567890", server: null });
    expect(typeStarCode("EUR1234567", "america")).toEqual({ code: "EUR-1234567", server: "europe" });
    expect(typeStarCode("EUR-ABC12345", "america")).toEqual({ code: "EUR-ABC12345", server: "europe" });
    expect(typeStarCode("THM1234567890", "america")).toEqual({ code: "THM-1234567890", server: "tw" });
    expect(typeStarCode("USA-1234567890", "europe")).toEqual(full);
    expect(typeStarCode("USA-USA1234567", "europe")).toEqual({ code: "USA-USA1234567", server: "america" });
    expect(typeStarCode("EUR12345", "america")).toEqual({ code: "USA-EUR12345", server: null });
    expect(starCodeError(typeStarCode("XYZ-1234567890", "america").code, "america")).toBe("code");
  });

  function typeOut(text: string, server: string, start = "") {
    let state = { code: start, dashed: false };
    let chosen = server;
    for (const key of text) {
      const split = splitStarCode(state.code);
      const shown = isServer(chosen) && (state.code === "" || split) ? (split?.tail ?? "") : state.code;
      const next = editStarCode(state, state.code, shown + key, chosen);
      state = { code: next.code, dashed: next.dashed };
      chosen = next.server ?? chosen;
    }
    return { code: state.code, server: chosen };
  }

  function pasteIn(text: string, server: string) {
    const next = editStarCode({ code: "", dashed: false }, "", text, server);
    return { code: next.code, server: next.server ?? server };
  }

  it("types and pastes the same code", () => {
    const cases: [string, string][] = [
      ["EUR-ABC12345", "america"],
      ["THM1234567890", "america"],
      ["XYZ-1234567890", "america"],
      ["USA-1234567890", "europe"],
      ["USA-USA1234567", "europe"],
      ["USA-USA1234567", "america"],
      ["eur1234567", "asia"],
      ["AB12CD34", "asia"],
      ["EUR-ABC12345", ""],
    ];
    for (const [text, server] of cases) {
      expect(typeOut(text, server), text).toEqual(pasteIn(text, server));
    }
    expect(typeOut("EUR-ABC12345", "america")).toEqual({ code: "EUR-ABC12345", server: "europe" });
    expect(typeOut("USA-1234567890", "europe")).toEqual({ code: "USA-1234567890", server: "america" });
    expect(typeOut("USA-USA1234567", "europe")).toEqual({ code: "USA-USA1234567", server: "america" });
    expect(typeOut("XYZ-1234567890", "america").code).toBe("XYZ-1234567890");
  });

  it("does nothing destructive midway through a prefix", () => {
    expect(typeOut("E", "america")).toEqual({ code: "USA-E", server: "america" });
    expect(typeOut("EU", "america")).toEqual({ code: "USA-EU", server: "america" });
    expect(typeOut("EUR", "america")).toEqual({ code: "USA-EUR", server: "america" });
    expect(typeOut("EUR-", "america")).toEqual({ code: "", server: "europe" });
    expect(typeOut("EUR-A", "america")).toEqual({ code: "EUR-A", server: "europe" });
  });

  it("moves a code to another server", () => {
    expect(retargetStarCode("USA-AB12CD34", "tw")).toBe("THM-AB12CD34");
    expect(retargetStarCode("", "tw")).toBe("");
    expect(retargetStarCode("OLD-PLANET", "tw")).toBe("OLD-PLANET");
    expect(starCodeTail("ASIA-AB12CD34")).toBe("AB12CD34");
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

describe("pasting a star code", () => {
  it("takes the full code with spaces, dashes, underscores and lower case", () => {
    const full = { code: "USA-1234567895", server: "america" };
    for (const typed of ["usa 1234567895", "USA-1234567895", "usa  1234 5678 95", "usa - 1234567895", "Usa_1234567895", "usa1234567895"]) {
      expect(typeStarCode(typed, "")).toEqual(full);
      expect(typeStarCode(typed, "america")).toEqual(full);
    }
    expect(editStarCode({ code: "", dashed: false }, "", "usa 1234567895", "")).toMatchObject(full);
    expect(typeStarCode("asia 12345678", "asia")).toEqual({ code: "ASIA-12345678", server: "asia" });
    expect(typeStarCode("thm 12345678", "")).toEqual({ code: "THM-12345678", server: "tw" });
    expect(typeStarCode("eur_ab12cd34", "")).toEqual({ code: "EUR-AB12CD34", server: "europe" });
  });

  it("still keeps a bare tail for the chosen server", () => {
    expect(typeStarCode("1234567895", "america")).toEqual({ code: "USA-1234567895", server: null });
  });
});
