import { describe, expect, it } from "vitest";
import { countdown, nextReset, secondsUntilReset } from "./daily-reset";

const at = (time: string) => Date.parse(`2026-12-06T${time}Z`);

describe("daily reset", () => {
  it("counts down to 11:00 UTC", () => {
    expect(secondsUntilReset(at("10:59:59"))).toBe(1);
    expect(secondsUntilReset(at("00:00:00"))).toBe(11 * 3600);
    expect(secondsUntilReset(at("23:00:00"))).toBe(12 * 3600);
  });

  it("starts a full day at the reset itself", () => {
    expect(secondsUntilReset(at("11:00:00"))).toBe(86_400);
    expect(nextReset(at("11:00:00")).toISOString()).toBe("2026-12-07T11:00:00.000Z");
  });

  it("gives the next reset as a date", () => {
    expect(nextReset(at("08:30:15.400")).toISOString()).toBe("2026-12-06T11:00:00.000Z");
  });

  it("formats the time left", () => {
    expect(countdown(0)).toBe("00:00:00");
    expect(countdown(3 * 3600 + 7 * 60 + 9)).toBe("03:07:09");
    expect(countdown(86_400)).toBe("24:00:00");
  });
});
