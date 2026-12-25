import type { ComponentProps } from "react";
import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import eng from "@/messages/eng.json";
import { BEFORE_RESET_TASKS } from "@/lib/daily-tasks";
import type { GameEvent } from "@/lib/game-events";

const held = vi.hoisted(() => ({
  account: "signedIn",
  daily: { day: "2026-12-25", done: [] as string[], custom: [] as string[] },
  closed: false,
}));

vi.mock("react", async (original) => {
  const react = await original<typeof import("react")>();
  return { ...react, useSyncExternalStore: (_: unknown, read: () => unknown) => read() };
});
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: ComponentProps<"a">) => <a href={href}>{children}</a>,
}));
vi.mock("@/app/components/account/account-store", async (original) => ({
  ...(await original<typeof import("@/app/components/account/account-store")>()),
  useAccount: () => ({ status: held.account }),
}));
vi.mock("@/app/components/server/server-store", () => ({ useServer: () => "america", useResetHour: () => 11 }));
vi.mock("./daily-store", async (original) => ({
  ...(await original<typeof import("./daily-store")>()),
  useDaily: () => held.daily,
}));
vi.mock("./later-group-store", () => ({ useLaterClosed: () => held.closed, setLaterClosed: () => {} }));
vi.mock("./use-reset-reminders", () => ({
  useResetReminders: () => ({ status: null, busy: false, turnOn: () => {}, turnOff: () => {} }),
}));

import { DailyTracker } from "./DailyTracker";

const NOW = Date.parse("2026-12-25T18:00:00Z");
const STARRY: GameEvent = {
  id: "starry-surprise-day",
  kind: "event",
  name: "Jingle! It's Starry Surprise Day!",
  start: Date.parse("2026-12-15T16:00:00Z"),
  end: Date.parse("2026-12-28T15:59:59Z"),
  untilClaimed: false,
  rewards: "",
  href: null,
  stages: [],
};

const render = (events: GameEvent[] = [STARRY]) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="eng" messages={eng} timeZone="UTC">
      <DailyTracker events={events} />
    </NextIntlClientProvider>,
  );
const words = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

describe("the daily tracker", () => {
  beforeEach(() => {
    vi.spyOn(Date, "now").mockReturnValue(NOW);
    held.account = "signedIn";
    held.daily = { day: "2026-12-25", done: [], custom: [] };
    held.closed = false;
  });

  it("counts only the first group in the ring, and the second group on its own", () => {
    held.daily.done = ["water", "market", "cook", "custom:Dust"];
    held.daily.custom = ["Dust"];
    const text = words(render());
    expect(text).toContain("1/12");
    expect(text).toContain("2 of 9");
  });

  it("is all done with the first group ticked and the rest open", () => {
    held.daily.custom = ["Dust"];
    held.daily.done = BEFORE_RESET_TASKS.filter((id) => id !== "pass");
    expect(words(render())).not.toContain("All done for today");
    held.daily.done = [...BEFORE_RESET_TASKS];
    expect(words(render())).toContain("All done for today");
  });

  it("names the running event and links its guide, and drops the task and its count once it is over", () => {
    expect(words(render())).toContain("Today's event tasks: Starry Surprise Day");
    expect(render()).toContain('href="/guides/starry-surprise-day"');
    vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-12-29T18:00:00Z"));
    expect(words(render())).not.toContain("event tasks");
    expect(words(render())).toContain("0/11");
    expect(words(render([]))).toContain("0/11");
  });

  it("closes the second group but keeps its count in view", () => {
    expect(render()).toContain('aria-expanded="true"');
    held.closed = true;
    const html = render();
    expect(html).toContain('aria-expanded="false"');
    expect(html).toMatch(/<div id="[^"]+" hidden="">/);
    expect(words(html)).toContain("0 of 9");
  });

  it("lists the player's own tasks after both groups", () => {
    held.daily.custom = ["Dust the shelves"];
    const text = words(render());
    const at = ["Before the reset", "Whenever you like", "Your own tasks", "Dust the shelves"].map((part) =>
      text.indexOf(part),
    );
    expect(at.every((place) => place >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });
});
