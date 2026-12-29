import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import eng from "@/messages/eng.json";

const clock = vi.hoisted(() => ({ now: null as string | null }));
vi.mock("@/app/components/calendar/minute-clock", () => ({
  useMinute: () => (clock.now ? Date.parse(clock.now) / 60_000 : null),
}));

import { CodeEnd } from "./CodeEnd";

const UNTIL = "2027-01-03T10:00:00+08:00";

function shown(until = UNTIL, open = true): string {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="eng" messages={eng as never} timeZone="UTC">
      <CodeEnd until={until} open={open} sentence />
    </NextIntlClientProvider>,
  )
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

describe("the end of a redeem code", () => {
  beforeEach(() => {
    vi.stubEnv("TZ", "America/Los_Angeles");
  });

  it("shows the plain date until the visitor's clock is known", () => {
    clock.now = null;
    expect(shown()).toBe("Until January 3, 2027");
  });

  it("shows the visitor's own date while the end is far off", () => {
    clock.now = "2026-12-28T00:00:00Z";
    expect(shown()).toBe("Until January 2, 2027");
  });

  it("marks the last three days, with the time where the visitor is", () => {
    clock.now = "2026-12-31T02:00:00Z";
    expect(shown()).toMatch(/^Ends soon Until January 2 at 6:00\sPM PST$/);
    clock.now = "2026-12-31T01:59:00Z";
    expect(shown()).toBe("Until January 2, 2027");
  });

  it("never marks a code that has ended or is used up", () => {
    clock.now = "2027-01-03T02:01:00Z";
    expect(shown()).toBe("Until January 2, 2027");
    clock.now = "2027-01-02T00:00:00Z";
    expect(shown(UNTIL, false)).toBe("Until January 2, 2027");
  });

  it("keeps a bare day on that day everywhere", () => {
    clock.now = "2027-01-02T00:00:00Z";
    expect(shown("2027-01-03")).toBe("Ends soon Until January 3, 2027");
  });
});
