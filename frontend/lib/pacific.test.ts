import { describe, expect, it } from "vitest";
import { formatterFor } from "@/i18n/format";
import { pacificDay, pacificIsoDay, pacificMoment, pacificRange } from "./pacific";

const format = formatterFor("eng");

describe("pacific times", () => {
  it("shows the calendar day in Pacific time, not UTC", () => {
    expect(pacificDay(format, "2026-12-04T04:00:00Z")).toBe("December 3, 2026");
    expect(pacificIsoDay("2026-12-04T04:00:00Z")).toBe("2026-12-03");
    expect(pacificIsoDay("2026-12-04T09:00:00Z")).toBe("2026-12-04");
  });

  it("names the zone and follows daylight saving", () => {
    expect(pacificMoment(format, "2026-12-04T04:00:00Z")).toBe("Dec 3, 2026, 8:00 PM PST");
    expect(pacificMoment(format, "2026-07-04T04:00:00Z")).toBe("Jul 3, 2026, 9:00 PM PDT");
  });

  it("joins a range and leaves an open end out", () => {
    expect(pacificRange(format, "2026-12-04T04:00:00Z", "2027-01-02T21:59:59Z")).toBe(
      "Dec 3, 2026, 8:00 PM PST - Jan 2, 2027, 1:59 PM PST",
    );
    expect(pacificRange(format, "2026-12-04T04:00:00Z")).toBe("Dec 3, 2026, 8:00 PM PST");
  });
});
