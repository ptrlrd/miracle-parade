import { describe, expect, it } from "vitest";
import eng from "@/messages/eng.json";
import {
  SCAN_REASONS,
  failedScan,
  focusAfter,
  holdsPrices,
  mayScanAgain,
  mergeLoadedScan,
  minutesUntil,
  reasonOfRefusal,
  scanReason,
  scanStage,
  scanWarnings,
  shownWait,
} from "./planet-scan";

const NOW = Date.parse("2026-12-28T05:00:00Z");
const typed = { starCode: "USA-1234ABCD", crops: [{}], source: "player" as const, scan: null };

describe("shownWait", () => {
  it("rounds up to ten seconds under a minute and to whole minutes above", () => {
    expect(shownWait(36)).toEqual({ unit: "seconds", value: 40 });
    expect(shownWait(50)).toEqual({ unit: "seconds", value: 50 });
    expect(shownWait(51)).toEqual({ unit: "minutes", value: 1 });
    expect(shownWait(61)).toEqual({ unit: "minutes", value: 2 });
  });

  it("is left out when the partner sends none", () => {
    expect(shownWait(null)).toBeNull();
    expect(shownWait(0)).toBeNull();
  });
});

describe("failures", () => {
  it("has a sentence for every reason and falls back for an unknown one", () => {
    const sentences: Record<string, string> = eng.marketBoard.planetScan.problems;
    for (const reason of SCAN_REASONS) expect(sentences[reason]).toBeTruthy();
    expect(scanReason("brand-new")).toBe("down");
    expect(scanReason(null)).toBe("down");
  });

  it("counts whole minutes until the next try", () => {
    const failed = failedScan("USA-1234ABCD", "down", NOW + 61_000);
    expect(failed.server).toBe("america");
    expect(minutesUntil(failed.retryAt, NOW)).toBe(2);
    expect(minutesUntil(failed.retryAt, NOW + 61_000)).toBe(0);
    expect(minutesUntil(null, NOW)).toBe(0);
  });
});

describe("scanWarnings", () => {
  it("says when the planet is on another server than the saved one", () => {
    expect(scanWarnings("EUR-1234ABCD", "america", null)).toEqual([
      { kind: "otherServer", server: "europe", saved: "america" },
    ]);
  });

  it("warns before another planet or typed prices are replaced", () => {
    expect(scanWarnings("USA-ZZZZ9999", "america", typed)).toEqual([
      { kind: "replacesOther", code: "USA-1234ABCD" },
    ]);
    expect(scanWarnings("usa-1234abcd", "america", typed)).toEqual([{ kind: "replacesTyped" }]);
  });

  it("says nothing for a rescan, a listing without prices or half a code", () => {
    expect(scanWarnings("USA-1234ABCD", "america", { ...typed, source: "scanned" })).toEqual([]);
    expect(scanWarnings("USA-1234ABCD", "america", { ...typed, crops: [] })).toEqual([]);
    expect(scanWarnings("USA-12", "europe", typed)).toEqual([]);
  });
});

describe("holdsPrices", () => {
  const scanned = [
    { id: "pineapple", price: 12 },
    { id: "rice", price: 9 },
  ];

  it("is true only while no price was changed", () => {
    expect(holdsPrices({ pineapple: "12", rice: "9", eggplant: "" }, scanned)).toBe(true);
    expect(holdsPrices({ pineapple: "13", rice: "9" }, scanned)).toBe(false);
    expect(holdsPrices({ pineapple: "12", rice: "9", eggplant: "20" }, scanned)).toBe(false);
    expect(holdsPrices({ pineapple: "12" }, scanned)).toBe(false);
    expect(holdsPrices({}, [])).toBe(false);
  });
});

describe("mergeLoadedScan", () => {
  const failed = failedScan("USA-1234ABCD", "closed", NOW);
  const done = { ...failed, state: "done" as const, reason: null };

  it("shows a finished scan only to the visitor who watched it", () => {
    expect(mergeLoadedScan(null, done)).toBeNull();
    expect(mergeLoadedScan(done, done)).toBe(done);
    expect(mergeLoadedScan(null, failed)).toBe(failed);
    expect(mergeLoadedScan(done, null)).toBeNull();
  });
});

describe("reasonOfRefusal", () => {
  it("takes the reason the server names and falls back to the status", () => {
    expect(reasonOfRefusal(503, "unavailable")).toBe("unavailable");
    expect(reasonOfRefusal(429, "limit")).toBe("limit");
    expect(reasonOfRefusal(409, "raced")).toBe("lost");
    expect(reasonOfRefusal(422, undefined)).toBe("shape");
    expect(reasonOfRefusal(429, undefined)).toBe("limit");
    expect(reasonOfRefusal(null, undefined)).toBe("down");
  });

  it("offers no second try for what is over for today", () => {
    const over = SCAN_REASONS.filter((reason) => !mayScanAgain(reason));
    expect(over).toEqual(["daily", "dayScans", "dayCodes", "newListings", "unavailable"]);
  });
});

describe("where the keyboard goes", () => {
  const failed = failedScan("USA-1234ABCD", "down", NOW);
  const shown = { scan: null, hasListing: false, starting: false, stopped: false, confirming: false };
  const target = (change: Partial<Parameters<typeof scanStage>[0]>) => focusAfter(scanStage({ ...shown, ...change }));

  it("moves to the message after a failure, a stop and a question", () => {
    expect(target({ scan: failed })).toBe("message");
    expect(target({ stopped: true })).toBe("message");
    expect(target({ confirming: true })).toBe("message");
  });

  it("moves to the heading while a scan runs and when it is done", () => {
    expect(target({ scan: { ...failed, state: "waiting" } })).toBe("heading");
    expect(target({ scan: { ...failed, state: "done" }, hasListing: true })).toBe("heading");
  });

  it("leaves the form alone when it opens", () => {
    expect(target({})).toBeNull();
  });

  it("goes to the Star Code after a question is put away", () => {
    expect(focusAfter("form", "confirm")).toBe("field");
    expect(focusAfter("failed", "confirm")).toBe("message");
  });

  it("holds on to the heading while a scan starts, and moves again when a second try fails", () => {
    expect(scanStage({ ...shown, scan: failed, starting: true })).toBe("starting");
    expect(target({ scan: failed, starting: true })).toBe("heading");
  });
});

describe("the wording", () => {
  it("names no way the prices are read", () => {
    const { planetScan, officialPosts } = eng.marketBoard;
    const words = JSON.stringify({ planetScan, officialPosts });
    expect(words).not.toMatch(/get in\b|while you're playing|leave the game|once an hour|within an hour/i);
  });
});
