import { describe, expect, it } from "vitest";
import {
  lookupFinished,
  lookupWhy,
  readStarCode,
  refusalWhy,
  siteServer,
  type LookupJob,
} from "./star-code";

describe("readStarCode", () => {
  it.each([
    ["EUR-AB23CD34", "EUR-AB23CD34", "europe"],
    ["asia ab23cd34", "ASIA-AB23CD34", "asia"],
    ["  usa-ab23cd34 ", "USA-AB23CD34", "america"],
    ["thm AB23 CD34 XY", "THM-AB23CD34XY", "tw"],
    ["EURAB23CD34", "EUR-AB23CD34", "europe"],
  ])("reads %s", (typed, code, server) => {
    expect(readStarCode(typed)).toEqual({ code, server });
  });

  it.each(["AB23CD34", "EUR-AB12CD34", "EUR-AB0CD34", "EUR-AB23C", "EUR-AB23CD34XYZ", "XYZ-AB23CD34", ""])(
    "refuses %s",
    (typed) => {
      expect(readStarCode(typed)).toBeNull();
    },
  );

  it("refuses very long input", () => {
    expect(readStarCode(`EUR-AB23CD34${" ".repeat(60)}`)).toBeNull();
  });
});

describe("lookup answers", () => {
  it("keeps known reasons and folds the rest into failed", () => {
    expect(lookupWhy("door")).toBe("door");
    expect(lookupWhy("cooldown")).toBe("cooldown");
    expect(lookupWhy("something new")).toBe("failed");
    expect(lookupWhy(null)).toBe("failed");
  });

  it("maps the public server names to the site's", () => {
    expect(siteServer("us")).toBe("america");
    expect(siteServer("cht")).toBe("tw");
    expect(siteServer("europe")).toBeNull();
    expect(siteServer(null)).toBeNull();
  });

  it("names refused calls by their status", () => {
    expect(refusalWhy(429)).toBe("cooldown");
    expect(refusalWhy(409)).toBe("many");
    expect(refusalWhy(500)).toBe("failed");
  });

  it("knows when a job is finished", () => {
    const job: LookupJob = {
      id: 1,
      code: "EUR-AB23CD34",
      server: "eu",
      status: "queued",
      why: null,
      position: 0,
      planet: null,
    };
    expect(lookupFinished(job)).toBe(false);
    expect(lookupFinished({ ...job, status: "running" })).toBe(false);
    expect(lookupFinished({ ...job, status: "ok" })).toBe(true);
    expect(lookupFinished({ ...job, status: "failed", why: "door" })).toBe(true);
  });
});
