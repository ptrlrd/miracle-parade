import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GameServer } from "@/lib/daily-reset";
import eng from "@/messages/eng.json";

const world = vi.hoisted(() => ({ now: null as string | null, server: "america" as GameServer }));
vi.mock("@/app/components/calendar/minute-clock", () => ({
  useMinute: () => (world.now ? Date.parse(world.now) / 60_000 : null),
}));
vi.mock("./server-store", () => ({ useServer: () => world.server }));

import { SeasonDaysLeft } from "./SeasonDaysLeft";

const AT = Date.parse("2027-02-22T23:59:59+08:00");

function shown(now: string | null, server: GameServer = "america", over = false, overNote?: string): string {
  world.now = now;
  world.server = server;
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="eng" messages={eng as never} timeZone="UTC">
      <SeasonDaysLeft season="Season of Snowfall" ending={{ at: AT, over }} overNote={overNote} />
    </NextIntlClientProvider>,
  ).replace(/<[^>]*>/g, "");
}

describe("the days a season has left", () => {
  beforeEach(() => {
    vi.stubEnv("TZ", "America/Los_Angeles");
  });

  it("counts days by the player's server, not the visitor's own clock", () => {
    expect(shown("2026-12-29T01:00:00Z")).toBe("Season of Snowfall ends February 22. 56 days left.");
    expect(shown("2026-12-29T01:00:00Z", "asia")).toBe("Season of Snowfall ends February 22. 55 days left.");
  });

  it("words the last two days on their own", () => {
    expect(shown("2027-02-21T12:00:00Z")).toBe("Season of Snowfall ends February 22. 1 day left.");
    expect(shown("2027-02-22T12:00:00Z")).toBe("Season of Snowfall ends today, February 22.");
  });

  it("turns to the past once the season is over", () => {
    expect(shown("2027-02-22T15:59:00Z")).toBe("Season of Snowfall ends today, February 22.");
    expect(shown("2027-02-22T16:00:00Z")).toBe("Season of Snowfall ended February 22, 2027.");
  });

  it("adds the note about the place only once the season is over", () => {
    const note = eng.place.seasonOver;
    expect(shown("2027-02-22T15:59:00Z", "america", false, note)).toBe("Season of Snowfall ends today, February 22.");
    expect(shown("2027-02-22T16:00:00Z", "america", false, note)).toBe(`Season of Snowfall ended February 22, 2027. ${note}`);
    expect(shown(null, "america", true, note)).toBe(`Season of Snowfall ended February 22, 2027. ${note}`);
  });

  it("promises no count before the visitor's clock is known", () => {
    expect(shown(null)).toBe("Season of Snowfall ends February 22.");
    expect(shown(null, "america", true)).toBe("Season of Snowfall ended February 22, 2027.");
  });
});
