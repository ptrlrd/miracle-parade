import { describe, expect, it } from "vitest";
import type { DataTable } from "@/lib/data-tables";
import {
  codeListChangedAt,
  codeStatus,
  lastChecked,
  monthTitle,
  newerDate,
  readRedeemTable,
  redeemCodes,
  redeemUrl,
  rewardParts,
  usableCodes,
  withoutCodeList,
} from "./redeem-codes";

describe("redeem codes", () => {
  it("reads each code once from the guide's links, in order", () => {
    const text = [
      "- [PTPL1204](https://planet.hoyoverse.com/en-us/redeem?code=PTPL1204)",
      "- [cozy](https://planet.hoyoverse.com/en-us/redeem?code=ptpl1204cozy)",
      "- [PTPL1204](https://planet.hoyoverse.com/ja-jp/redeem?code=PTPL1204)",
      "No link here: PTPL9999",
    ].join("\n");
    expect(redeemCodes(text)).toEqual(["PTPL1204", "PTPL1204COZY"]);
  });

  it("links to the official page in the reader's language", () => {
    expect(redeemUrl("PTPL1204", "eng")).toBe("https://planet.hoyoverse.com/en-us/redeem?code=PTPL1204");
    expect(redeemUrl("PTPL1204", "jpn")).toBe("https://planet.hoyoverse.com/ja-jp/redeem?code=PTPL1204");
  });

  it("links to the English page for a language with no page of its own listed", () => {
    expect(redeemUrl("PTPL1204", "kor")).toBe("https://planet.hoyoverse.com/en-us/redeem?code=PTPL1204");
  });
});

describe("the redeem codes table", () => {
  const table = {
    title: { eng: "Redeem Codes" },
    sections: [
      {
        id: "codes",
        title: { eng: "Codes" },
        columns: [],
        rows: [
          { code: "ptpl1204", reward: { eng: "Curio Sea Whistle ×10" }, state: "reported", until: "2027-01-03T10:00:00+08:00", firstSeen: "2026-12-06", checked: "2026-12-10" },
          { code: "EB6BZW2FK4YV", reward: { eng: "Sea Whistle ×1" }, state: "official", until: "2027-02-24T23:59:00+08:00", firstSeen: "2026-12-06", checked: "2026-12-09" },
          { code: "PTPL1204COZY", reward: { eng: "Lucasprout ×60" }, state: "reported", firstSeen: "soon", checked: "2026-12-10" },
          { code: "PTPL1204", reward: { eng: "again" }, state: "reported" },
          { code: "<script>", state: "official" },
          { code: 12 },
        ],
      },
    ],
  } as unknown as DataTable;
  const codes = readRedeemTable(table);
  const at = (day: string) => Date.parse(`${day}T00:00:00Z`);

  it("reads each well-formed code once", () => {
    expect(codes.map((code) => code.code)).toEqual(["PTPL1204", "EB6BZW2FK4YV", "PTPL1204COZY"]);
    expect(codes[2]).toMatchObject({ official: false, until: null, firstSeen: null, checked: "2026-12-10" });
    expect(readRedeemTable(null)).toEqual([]);
  });

  it("calls a reported code active once it has been verified", () => {
    const verified = readRedeemTable({
      ...table,
      sections: [{ ...table.sections[0], rows: [{ code: "PTPL1204COZY", state: "reported", verified: "2026-12-10" }] }],
    } as unknown as DataTable);
    expect(codeStatus(verified[0], at("2026-12-10"))).toBe("active");
    expect(usableCodes(verified, at("2026-12-10")).map((code) => code.code)).toEqual(["PTPL1204COZY"]);
  });

  it("calls a code claimed once every use of it is gone, and leaves it out of the usable list", () => {
    const gone = readRedeemTable({
      ...table,
      sections: [{ ...table.sections[0], rows: [{ code: "EB6BZW2FK4YV", state: "official", claimed: "2026-12-10", until: "2027-02-24T23:59:00+08:00" }] }],
    } as unknown as DataTable);
    expect(codeStatus(gone[0], at("2026-12-10"))).toBe("claimed");
    expect(codeStatus(gone[0], at("2027-02-25"))).toBe("expired");
    expect(usableCodes(gone, at("2026-12-10"))).toEqual([]);
  });

  it("calls a code active only when the game announced it, and expired after its end date", () => {
    expect(codes.map((code) => codeStatus(code, at("2026-12-10")))).toEqual(["unconfirmed", "active", "unconfirmed"]);
    expect(codes.map((code) => codeStatus(code, at("2027-01-04")))).toEqual(["expired", "active", "unconfirmed"]);
    expect(codeStatus(codes[1], at("2027-02-25"))).toBe("expired");
  });

  it("offers the codes that can still work, announced ones first", () => {
    expect(usableCodes(codes, at("2027-01-04")).map((code) => code.code)).toEqual(["EB6BZW2FK4YV", "PTPL1204COZY"]);
  });

  it("knows the last day the list was checked", () => {
    expect(lastChecked(codes)).toBe("2026-12-10");
    expect(lastChecked([])).toBeNull();
  });

  describe("the day the list last changed", () => {
    const list = (...rows: Record<string, string>[]) =>
      ({ title: {}, sections: [{ id: "codes", title: {}, columns: [], rows }] }) as DataTable;
    const row = { code: "PTPL1204", firstSeen: "2026-12-06" };

    it("counts a new code, a confirmed code and a code that ended, but not a check", () => {
      expect(codeListChangedAt(list(row, { ...row, checked: "2026-12-25" }), "2026-12-26")).toBe("2026-12-06");
      expect(codeListChangedAt(list({ ...row, verified: "2026-12-10" }), "2026-12-26")).toBe("2026-12-10");
      expect(codeListChangedAt(list({ ...row, claimed: "2026-12-12" }), "2026-12-26")).toBe("2026-12-12");
      const until = "2026-12-24T23:59:00+08:00";
      expect(codeListChangedAt(list({ ...row, until }), "2026-12-26")).toBe(until);
    });

    it("ignores an end that has not come yet and dates in the future", () => {
      const until = "2027-01-05T23:59:00+08:00";
      expect(codeListChangedAt(list({ ...row, until, verified: "2027-01-01" }), "2026-12-26")).toBe("2026-12-06");
    });

    it("has no answer without a list or a valid code", () => {
      expect(codeListChangedAt(null, "2026-12-26")).toBeNull();
      expect(codeListChangedAt(list({ code: "no", firstSeen: "2026-12-06" }), "2026-12-26")).toBeNull();
    });

    it("keeps the exact time over the bare day it falls on", () => {
      expect(newerDate("2026-12-26T07:39:27+00:00", "2026-12-26")).toBe("2026-12-26T07:39:27+00:00");
      expect(newerDate("2026-12-22T07:39:27+00:00", "2026-12-26")).toBe("2026-12-26");
    });
  });

  it("puts the month and year in the page title", () => {
    expect(monthTitle("Petit Planet Redeem Codes", "2026-12-10", "eng")).toBe("Petit Planet Redeem Codes (December 2026)");
    expect(monthTitle("Petit Planet Redeem Codes", "2027-01-01", "eng")).toBe("Petit Planet Redeem Codes (January 2027)");
  });

  it("splits a reward into item names and amounts", () => {
    expect(rewardParts("Quartz ×1, Stone ×10, Dough ×1,000")).toEqual([
      { name: "Quartz", amount: 1 },
      { name: "Stone", amount: 10 },
      { name: "Dough", amount: 1000 },
    ]);
    expect(rewardParts("A surprise")).toEqual([{ name: "A surprise", amount: null }]);
  });

  it("drops a list of code links that only repeats the table", () => {
    const text = [
      "Tap a code.",
      "",
      "## Codes",
      "",
      "- [PTPL1204](https://planet.hoyoverse.com/ja-jp/redeem?code=PTPL1204)",
      "- [CUPTPL1204](https://planet.hoyoverse.com/ja-jp/redeem?code=CUPTPL1204)",
      "",
      "## How to redeem",
      "",
      "1. Open the page.",
    ].join("\n");
    expect(withoutCodeList(text)).toBe("Tap a code.\n\n## How to redeem\n\n1. Open the page.");
  });
});
