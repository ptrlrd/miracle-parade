import { describe, expect, it } from "vitest";
import { needsConsent, parseChoice, shouldAskConsent, shouldLoadAnalytics } from "./analytics-consent";

describe("which time zones need consent", () => {
  it("asks in Europe", () => {
    for (const zone of ["Europe/Berlin", "Europe/London", "Europe/Zurich", "Europe/Oslo", "Europe/Dublin"]) {
      expect(needsConsent(zone)).toBe(true);
    }
  });

  it("asks on the Atlantic islands that belong to Europe", () => {
    for (const zone of [
      "Atlantic/Reykjavik",
      "Atlantic/Canary",
      "Atlantic/Madeira",
      "Atlantic/Azores",
      "Atlantic/Faroe",
    ]) {
      expect(needsConsent(zone)).toBe(true);
    }
  });

  it("asks in the parts of the European Union whose zones are filed under other continents", () => {
    for (const zone of ["Asia/Nicosia", "Asia/Famagusta", "Africa/Ceuta", "Indian/Reunion", "America/Martinique"]) {
      expect(needsConsent(zone)).toBe(true);
    }
  });

  it("does not ask elsewhere", () => {
    for (const zone of ["America/New_York", "Asia/Tokyo", "Australia/Sydney", "Atlantic/Bermuda", "Africa/Cairo"]) {
      expect(needsConsent(zone)).toBe(false);
    }
  });

  it("asks when the zone is unknown", () => {
    for (const zone of [null, undefined, "", "  ", "UTC", "Etc", "GMT", "Etc/UTC", "Etc/GMT-1"]) {
      expect(needsConsent(zone)).toBe(true);
    }
  });
});

describe("stored choice", () => {
  it("reads only yes and no", () => {
    expect(parseChoice("yes")).toBe("yes");
    expect(parseChoice("no")).toBe("no");
    for (const raw of [null, undefined, "", "1", "YES", "true", 1]) expect(parseChoice(raw)).toBeNull();
  });
});

describe("loading the tag", () => {
  it("waits for an answer where consent is needed", () => {
    expect(shouldLoadAnalytics(null, "Europe/Berlin")).toBe(false);
    expect(shouldLoadAnalytics(null, null)).toBe(false);
    expect(shouldLoadAnalytics("yes", "Europe/Berlin")).toBe(true);
    expect(shouldLoadAnalytics("no", "Europe/Berlin")).toBe(false);
  });

  it("loads elsewhere unless turned off", () => {
    expect(shouldLoadAnalytics(null, "America/New_York")).toBe(true);
    expect(shouldLoadAnalytics("yes", "America/New_York")).toBe(true);
    expect(shouldLoadAnalytics("no", "America/New_York")).toBe(false);
  });

  it("honors yes with an unknown zone", () => {
    expect(shouldLoadAnalytics("yes", undefined)).toBe(true);
  });
});

describe("asking", () => {
  it("asks only where consent is needed and nothing is stored", () => {
    expect(shouldAskConsent(null, "Europe/Paris")).toBe(true);
    expect(shouldAskConsent(null, "")).toBe(true);
    expect(shouldAskConsent("yes", "Europe/Paris")).toBe(false);
    expect(shouldAskConsent("no", "Europe/Paris")).toBe(false);
    expect(shouldAskConsent(null, "Asia/Seoul")).toBe(false);
  });
});
