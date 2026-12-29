import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { GameServer } from "@/lib/daily-reset";
import type { KeepsakeTrack, PaceChoices } from "@/lib/season-pace";
import eng from "@/messages/eng.json";

const world = vi.hoisted(() => ({
  now: null as string | null,
  server: "asia" as GameServer,
  saved: null as PaceChoices | null,
  ticked: [] as string[],
}));
vi.mock("@/app/components/calendar/minute-clock", () => ({
  useMinute: () => (world.now ? Date.parse(world.now) / 60_000 : null),
}));
vi.mock("@/app/components/server/server-store", () => ({ useServer: () => world.server }));
vi.mock("@/app/components/daily/daily-store", () => ({
  useDaily: () => ({}),
  doneToday: () => world.ticked,
}));
vi.mock("./season-pace-store", () => ({ usePace: () => world.saved, writePace: () => {} }));
vi.mock("@/i18n/navigation", () => ({ Link: () => null }));

import { SeasonPace } from "./SeasonPace";

const FREE = [6, 6, 6, 10, 10, 10, 10, 10, 10, 11, 12];
const TRACKS: KeepsakeTrack[] = ["Medowlyn", "Rebella", "Heyu"].map((name) => ({
  id: name.toLowerCase(),
  name,
  free: FREE,
  pass: [13],
}));
const AT = Date.parse("2027-02-22T23:59:59+08:00");
const DEC_29 = "2026-12-29T04:00:00Z";

function shown(saved: PaceChoices | null, now: string | null = DEC_29, over = false): string {
  world.saved = saved;
  world.now = now;
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="eng" messages={eng as never} timeZone="UTC">
      <SeasonPace tracks={TRACKS} passLabel="Travel Pass" daily={4} ending={{ at: AT, over }} />
    </NextIntlClientProvider>,
  );
}

const answer = (html: string) =>
  (/aria-live="polite"[^>]*>(.*?)<\/div>/.exec(html)?.[1] ?? "").replace(/<\/p>/g, " ").replace(/<[^>]*>/g, "").trim();
const chosen = (over: Partial<PaceChoices> = {}): PaceChoices => ({ reached: {}, have: 0, pass: false, perDay: null, ...over });
const all = (stage: number) => Object.fromEntries(TRACKS.map((track) => [track.id, stage]));

describe("the season pacing calculator", () => {
  it("asks for the stages before anything is entered, with every control already there", () => {
    const html = shown(null);
    expect(answer(html)).toBe("Set the stages you&#x27;ve reached to see if you&#x27;ll finish.");
    expect(html).toContain("Will you finish in time?");
    for (const label of ["Medowlyn", "Rebella", "Heyu", "Travel Pass", "Archiboos you have", "Archiboos a day"]) {
      expect(html).toContain(label);
    }
    expect(html).toMatch(/aria-label="Archiboos a day"[^>]*value="4"/);
    expect(html).not.toContain("Start over");
  });

  it("shows the same prompt before the visitor's clock is known", () => {
    expect(answer(shown(chosen(), null))).toBe("Set the stages you&#x27;ve reached to see if you&#x27;ll finish.");
  });

  it("says how far short a player starting today is and who they can still finish", () => {
    const html = shown(chosen());
    expect(answer(html)).toBe(
      "You&#x27;ll be about 83 short. You need 303 more and can earn about 220 in 55 days. You can still finish Medowlyn and Rebella.",
    );
    expect(html).toContain("Start over");
  });

  it("earns one day less once today's Daily Footprints are ticked", () => {
    world.ticked = ["footprints"];
    expect(answer(shown(chosen()))).toContain("can earn about 216 in 54 days");
    world.ticked = [];
  });

  it("says when the player will make it", () => {
    expect(answer(shown(chosen({ reached: all(5), have: 20 })))).toBe(
      "You&#x27;ll make it, with about 51 to spare. You need 169 more and can earn about 220 in 55 days.",
    );
  });

  it("asks the player to choose when no track can be finished", () => {
    expect(answer(shown(chosen(), "2027-02-19T04:00:00Z"))).toBe(
      "You&#x27;ll be about 291 short. You need 303 more and can earn about 12 in 3 days. Pick the Keepsakes you want most.",
    );
  });

  it("counts the pass stage and one more a day with the pass", () => {
    const html = shown(chosen({ pass: true }));
    expect(answer(html)).toContain("You need 342 more and can earn about 275 in 55 days.");
    expect(html).toContain('aria-checked="true"');
    expect(html).toMatch(/aria-label="Archiboos a day"[^>]*value="5"/);
  });

  it("congratulates a player who has finished every track", () => {
    expect(answer(shown(chosen({ reached: all(11) })))).toBe("You&#x27;ve finished every track. Nice!");
  });

  it("is gone once the season is over", () => {
    expect(shown(chosen(), "2027-02-22T16:00:00Z")).toBe("");
    expect(shown(chosen(), null, true)).toBe("");
  });
});
