import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { changeDaily, savePlanet } from "./planet-save.fake";

vi.setConfig({ testTimeout: 60_000 });

const USER = "user-1";
const EMPTY_SERVER = {
  name: "",
  galaxy: "",
  found: {} as Record<string, string>,
  stars: {} as Record<string, { level: number; radiant: boolean }>,
  daily: { day: "", done: [] as string[], custom: [] as string[] },
};

type Server = typeof EMPTY_SERVER & { player?: Record<string, string> };
type Reply = { status?: number; retryAfter?: number; wait?: number };
type Sent = { at: number; path: string; body: Record<string, never>; keepalive: boolean };

function browser(stored: Record<string, string>) {
  const storage = new Map(Object.entries(stored));
  const target = new EventTarget();
  const doc = Object.assign(new EventTarget(), { visibilityState: "visible" });
  vi.stubGlobal("document", doc);
  vi.stubGlobal(
    "window",
    Object.assign(target, {
      localStorage: {
        getItem: (key: string) => storage.get(key) ?? null,
        setItem: (key: string, value: string) => void storage.set(key, value),
        removeItem: (key: string) => void storage.delete(key),
      },
      setTimeout: (...args: Parameters<typeof setTimeout>) => setTimeout(...args),
      clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
    }),
  );
  return { storage, target, doc };
}

let pageClockAhead = 0;

const refusedDays = (changes: { day?: string }[]): string[] => {
  const latest = new Date(Date.now() - pageClockAhead - 5 * 3_600_000).toISOString().slice(0, 10);
  return changes.flatMap(({ day }) => (day && day > latest ? [day] : []));
};

type Refuses = (path: string, body: Record<string, never>) => boolean;

function backend(replies: Reply[], reads: Reply[], start: Partial<Server>, refuses?: Refuses) {
  const server: Server = { ...structuredClone(EMPTY_SERVER), ...structuredClone(start) };
  const posts: Sent[] = [];
  vi.stubGlobal("fetch", async (path: string, init: RequestInit) => {
    if (init.method === "GET") {
      const read = reads.shift() ?? {};
      if (read.wait) await new Promise((resolve) => setTimeout(resolve, read.wait));
      return read.status ? new Response("{}", { status: read.status }) : Response.json(server);
    }
    const body = JSON.parse(String(init.body));
    posts.push({ at: Date.now(), path, body, keepalive: init.keepalive === true });
    const reply = replies.shift() ?? {};
    if (reply.wait) await new Promise((resolve) => setTimeout(resolve, reply.wait));
    if (refuses?.(path, body)) return new Response("{}", { status: 422 });
    if (reply.status) {
      return new Response("{}", {
        status: reply.status,
        headers: reply.retryAfter ? { "retry-after": String(reply.retryAfter) } : {},
      });
    }
    if (path.endsWith("/found")) {
      for (const id of body.remove) delete server.found[id];
      Object.assign(server.found, body.add);
      return Response.json({ found: { ...server.found } });
    }
    if (path.endsWith("/stars")) {
      Object.assign(server.stars, body.set, body.merge);
      return Response.json({ stars: { ...server.stars } });
    }
    const days = refusedDays(body.dailyChanges);
    savePlanet(server, {
      ...body,
      dailyChanges: body.dailyChanges.filter(({ day }: { day?: string }) => !day || !days.includes(day)),
    });
    return Response.json({ ...server, ...(days.length > 0 ? { refusedDays: days } : {}) });
  });
  return { server, posts };
}

async function open(
  replies: Reply[] = [],
  stored: Record<string, string> | null = null,
  { reads = [], server = {}, refuses }: { reads?: Reply[]; server?: Partial<Server>; refuses?: Refuses } = {},
) {
  const page = browser(stored ?? { "mp-sync": JSON.stringify({ user: USER, dirty: false }) });
  const api = backend(replies, reads, server, refuses);
  vi.resetModules();
  const { startPlanetSession } = await import("./planet-session");
  const found = await import("@/app/components/found/found-store");
  const stars = await import("@/app/components/found/stars-store");
  const planet = await import("@/app/components/planet/my-planet");
  const player = await import("./player-store");
  const daily = await import("@/app/components/daily/daily-store");
  const notes: (string | null)[] = [];
  const stop = startPlanetSession(USER, (shown) => notes.push(shown));
  await vi.advanceTimersByTimeAsync(10);
  return { ...page, ...api, found, stars, planet, player, daily, notes, stop };
}

const paths = (posts: Sent[]) => posts.map((sent) => sent.path.replace("/api/auth/planet", "") || "/");
const FIVE_MINUTES = 300_000;

beforeEach(() => {
  pageClockAhead = 0;
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("how many saves a signed-in session makes", () => {
  it("saves one found mark with one request and then stays silent for five minutes", async () => {
    const page = await open();
    page.found.setFound("critter.1", "critter", true);
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(paths(page.posts)).toEqual(["/found"]);
    expect(page.server.found).toEqual({ "critter.1": "critter" });
  });

  it("saves one planet change with one request and then stays silent", async () => {
    const page = await open();
    page.planet.setPlanetName("Aster");
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(paths(page.posts)).toEqual(["/"]);
    expect(page.server.name).toBe("Aster");
    const left = await open([], Object.fromEntries(page.storage), { server: page.server });
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(left.posts).toEqual([]);
  });

  it("sends nothing at all while idle for five minutes", async () => {
    const page = await open();
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(page.posts).toEqual([]);
  });

  it("puts ten quick marks into one request", async () => {
    const page = await open();
    for (let at = 0; at < 10; at += 1) {
      page.found.setFound(`critter.${at}`, "critter", true);
      await vi.advanceTimersByTimeAsync(100);
    }
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(paths(page.posts)).toEqual(["/found"]);
    expect(Object.keys(page.server.found)).toHaveLength(10);
  });

  it("sends a star with its found mark once each", async () => {
    const page = await open();
    page.stars.chooseStars("critter.1", { level: 2, radiant: false });
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(paths(page.posts)).toEqual(["/found", "/stars"]);
    expect(page.server.stars).toEqual({ "critter.1": { level: 2, radiant: false } });
  });

  it("merges a first sign-in on this device once and then stays silent", async () => {
    const page = await open([], { "mp-found": JSON.stringify({ "critter.9": "critter" }) });
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(paths(page.posts)).toEqual(["/found"]);
    page.planet.setPlanetName("Aster");
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(paths(page.posts)).toEqual(["/found", "/"]);
  });

  it("merges islet chest marks made before the first sign-in with the ones on the account", async () => {
    const server = { ...EMPTY_SERVER, found: { "islet.dune:chest": "islet" } };
    const page = await open([], { "mp-found": JSON.stringify({ "islet.dune:rare-chest": "islet" }) }, { server });
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(page.posts.map(({ body }) => body)).toEqual([{ add: { "islet.dune:rare-chest": "islet" }, remove: [] }]);
    const both = { "islet.dune:chest": "islet", "islet.dune:rare-chest": "islet" };
    expect(page.server.found).toEqual(both);
    expect(page.found.readFound()).toEqual(both);
  });

  it("sends an edit made during a save once, after that save", async () => {
    const page = await open([{ wait: 4000 }]);
    page.found.setFound("critter.1", "critter", true);
    await vi.advanceTimersByTimeAsync(2500);
    page.found.setFound("critter.2", "critter", true);
    await vi.advanceTimersByTimeAsync(2900);
    expect(page.posts).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(paths(page.posts)).toEqual(["/found", "/found"]);
    expect(page.posts[1].body.add).toEqual({ "critter.2": "critter" });
    expect(Object.keys(page.server.found)).toEqual(["critter.1", "critter.2"]);
    expect(Object.keys(page.found.readFound()).sort()).toEqual(["critter.1", "critter.2"]);
  });
});

describe("saves that fail", () => {
  it("retries once after a single failure and then stays silent", async () => {
    const page = await open([{ status: 500 }]);
    page.found.setFound("critter.1", "critter", true);
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(page.posts).toHaveLength(2);
    expect(page.posts[1].at - page.posts[0].at).toBe(4000);
    expect(page.server.found).toEqual({ "critter.1": "critter" });
    expect(page.notes.at(-1)).toBe(null);
  });

  it("backs off to one try a minute while the server keeps failing, even while marking", async () => {
    const page = await open(Array.from({ length: 50 }, () => ({ status: 500 })));
    for (let at = 0; at < 60; at += 1) {
      page.found.setFound(`critter.${at}`, "critter", true);
      await vi.advanceTimersByTimeAsync(5000);
    }
    const gaps = page.posts.slice(1).map((sent, at) => sent.at - page.posts[at].at);
    expect(gaps.slice(0, 3)).toEqual([4000, 15000, 45000]);
    expect(gaps.slice(3).every((gap) => gap === 60_000)).toBe(true);
    expect(page.posts.length).toBeLessThanOrEqual(8);
    expect(page.notes.at(-1)).toBe("waiting");
  });

  it("sends nothing extra while the tab is switched twenty times during an outage", async () => {
    const page = await open([{ status: 500 }]);
    page.found.setFound("critter.1", "critter", true);
    await vi.advanceTimersByTimeAsync(1500);
    for (let at = 0; at < 20; at += 1) {
      page.target.dispatchEvent(new Event("focus"));
      page.target.dispatchEvent(new Event("online"));
      page.doc.dispatchEvent(new Event("visibilitychange"));
      await vi.advanceTimersByTimeAsync(100);
    }
    expect(page.posts).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(page.posts).toHaveLength(2);
  });

  it("waits as long as a 429 asks, whatever happens meanwhile, then sends once", async () => {
    const page = await open([{ status: 429, retryAfter: 42 }]);
    page.found.setFound("critter.1", "critter", true);
    await vi.advanceTimersByTimeAsync(2000);
    expect(page.posts).toHaveLength(1);
    page.found.setFound("critter.2", "critter", true);
    page.target.dispatchEvent(new Event("focus"));
    page.target.dispatchEvent(new Event("online"));
    page.target.dispatchEvent(new Event("pagehide"));
    await vi.advanceTimersByTimeAsync(39_000);
    expect(page.posts).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(page.posts).toHaveLength(2);
    expect(page.posts[1].at - page.posts[0].at).toBe(42_000);
    expect(Object.keys(page.server.found)).toHaveLength(2);
  });
});

describe("leaving the page", () => {
  it("sends everything unsent once, in requests that outlive the page", async () => {
    const page = await open([{ wait: 50 }, { wait: 10 }]);
    page.found.setFound("critter.1", "critter", true);
    page.planet.setPlanetName("Aster");
    page.doc.visibilityState = "hidden";
    page.doc.dispatchEvent(new Event("visibilitychange"));
    page.target.dispatchEvent(new Event("pagehide"));
    expect(paths(page.posts)).toEqual(["/found", "/"]);
    expect(page.posts.every((sent) => sent.keepalive)).toBe(true);
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(page.posts).toHaveLength(2);
    expect(Object.keys(page.found.readFound())).toEqual(["critter.1"]);
  });

  it("sends a batch too large to outlive the page as a normal request and keeps it until it is saved", async () => {
    const marks = Object.fromEntries(
      Array.from({ length: 1500 }, (_, at) => [`furniture.a-long-entry-name-${at}`, { op: "add", kind: "furniture" }]),
    );
    const page = await open([{ status: 500, wait: 3000 }]);
    page.storage.set("mp-found-pending", JSON.stringify(marks));
    page.planet.setPlanetName("Aster");
    page.target.dispatchEvent(new Event("pagehide"));
    expect(page.posts.map((sent) => sent.keepalive)).toEqual([false, true]);
    expect(paths(page.posts)).toEqual(["/found", "/"]);
    await vi.advanceTimersByTimeAsync(3000);
    expect(Object.keys(JSON.parse(page.storage.get("mp-found-pending")!))).toHaveLength(1500);
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(Object.keys(page.server.found)).toHaveLength(1500);
    expect(page.storage.has("mp-found-pending")).toBe(false);
  });

  it("sends nothing when everything is saved", async () => {
    const page = await open();
    page.target.dispatchEvent(new Event("pagehide"));
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(page.posts).toEqual([]);
  });

  it("keeps what could not be sent and sends it once on the next visit", async () => {
    const page = await open([{ status: 500 }]);
    page.found.setFound("critter.1", "critter", true);
    page.target.dispatchEvent(new Event("pagehide"));
    await vi.advanceTimersByTimeAsync(10);
    page.stop();
    const stored = Object.fromEntries(page.storage);
    const next = await open([], stored);
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(paths(next.posts)).toEqual(["/found"]);
  });
});

const REMOTE_PLAYER = { name: "Remote", uid: "999000111", server: "europe", starCode: "", neighbor: "" };
const REMOTE = {
  name: "Far away",
  galaxy: "galaxy.one",
  daily: { day: "2026-12-23", done: ["a"], custom: ["Feed the koi"] },
  player: REMOTE_PLAYER,
};

describe("changes made before the account was read", () => {
  it("holds a first change back until the account is read, then merges it", async () => {
    const page = await open([], {}, { reads: [{ status: 500 }, { status: 500 }, { status: 500 }], server: REMOTE });
    page.planet.setPlanetName("Aster");
    page.daily.addCustomTask("Water the melons");
    page.target.dispatchEvent(new Event("pagehide"));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(page.posts).toEqual([]);
    expect(page.notes.at(-1)).toBe("waiting");
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(paths(page.posts)).toEqual(["/"]);
    expect(page.server).toMatchObject({
      name: "Aster",
      galaxy: "galaxy.one",
      player: REMOTE_PLAYER,
      daily: { day: "2026-12-23", done: ["a"], custom: ["Feed the koi", "Water the melons"] },
    });
    expect(page.player.readPlayer()).toEqual(REMOTE_PLAYER);
    expect(page.notes.at(-1)).toBe(null);
  });

  it("keeps trying to read the account at the slow pace instead of giving up", async () => {
    const page = await open([], {}, { reads: Array.from({ length: 6 }, () => ({ status: 503 })), server: REMOTE });
    page.planet.setPlanetName("Aster");
    await vi.advanceTimersByTimeAsync(2 * FIVE_MINUTES);
    expect(page.server.name).toBe("Aster");
    expect(page.server.player).toEqual(REMOTE_PLAYER);
  });

  it("changes only what was changed here when the account moved on elsewhere", async () => {
    const first = await open([{ status: 500 }], null, { server: REMOTE });
    first.planet.setPlanetName("Aster");
    first.target.dispatchEvent(new Event("pagehide"));
    await vi.advanceTimersByTimeAsync(10);
    first.stop();
    const moved = { ...REMOTE, galaxy: "galaxy.two", player: { ...REMOTE_PLAYER, name: "Renamed" } };
    const next = await open([], Object.fromEntries(first.storage), { server: moved });
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(next.server).toMatchObject({ ...moved, name: "Aster" });
    expect(paths(next.posts)).toEqual(["/"]);
  });

  it("can clear a detail, and an old task list never replaces a newer day", async () => {
    const page = await open([], null, { reads: [{ status: 500 }], server: REMOTE });
    page.daily.writeDaily({ day: "2026-12-22", done: ["b"], custom: [] });
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(page.daily.ticksOn(page.server.daily, "2026-12-23")).toEqual(["a"]);
    expect(page.daily.ticksOn(page.daily.readDaily(), "2026-12-23")).toEqual(["a"]);
    page.planet.setPlanetName("");
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(page.server.name).toBe("");
  });

  it("shows no unsaved note when only the read fails", async () => {
    const page = await open([], null, { reads: Array.from({ length: 9 }, () => ({ status: 500 })) });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(page.notes).not.toContain("waiting");
    page.planet.setPlanetName("Aster");
    expect(page.notes.at(-1)).toBe("waiting");
  });
});

describe("a daily list changed in the overlay while the page is open", () => {
  const DAY = "2026-12-23";
  const START = { day: DAY, done: ["a", "b"], custom: ["Feed the koi"] };
  const OVERLAY = { day: DAY, add: ["overlay"], remove: ["b"], addCustom: ["Sweep"] };
  const NOON = Date.parse(`${DAY}T20:00:00Z`);

  const openWithOverlayChange = async (replies: Reply[] = []) => {
    vi.setSystemTime(NOON);
    const page = await open(replies, null, { server: { daily: START } });
    page.server.daily = changeDaily(page.server.daily, OVERLAY);
    return page;
  };
  const BOTH = { day: DAY, done: ["overlay", "c"], custom: ["Feed the koi", "Sweep"] };

  it("sends only the ticks made here, and shows the ones made there", async () => {
    const page = await openWithOverlayChange();
    page.daily.toggleTask("a", Date.now());
    page.daily.toggleTask("c", Date.now());
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(page.posts.map((sent) => sent.body.dailyChanges)).toEqual([[{ day: DAY, add: ["c"], remove: ["a"] }]]);
    expect(page.server.daily).toEqual(BOTH);
    expect(page.daily.readDaily()).toEqual(BOTH);
  });

  it("changes no part of the list when only the planet name changed", async () => {
    const page = await openWithOverlayChange();
    page.planet.setPlanetName("Aster");
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(page.posts.map((sent) => sent.body.dailyChanges)).toEqual([[]]);
    expect(page.server.daily).toEqual(changeDaily(START, OVERLAY));
  });

  it("adds and removes own tasks without dropping one added there", async () => {
    const page = await openWithOverlayChange();
    page.daily.addCustomTask("Dust");
    page.daily.removeCustomTask("Feed the koi");
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(page.server.daily.custom).toEqual(["Sweep", "Dust"]);
    expect(page.daily.readDaily().custom).toEqual(["Sweep", "Dust"]);
  });

  it("joins a new day the overlay already started", async () => {
    const page = await openWithOverlayChange();
    page.server.daily = { ...START, day: "2026-12-24", done: ["early"] };
    vi.setSystemTime(NOON + 86_400_000);
    page.daily.toggleTask("c", Date.now());
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(page.server.daily).toMatchObject({ day: "2026-12-24", done: ["early", "c"] });
  });

  it("keeps a tick and an untick made while the save was on its way", async () => {
    const page = await openWithOverlayChange([{ wait: 4000 }]);
    page.daily.toggleTask("c", Date.now());
    await vi.advanceTimersByTimeAsync(2500);
    page.daily.toggleTask("a", Date.now());
    page.daily.toggleTask("d", Date.now());
    await vi.advanceTimersByTimeAsync(3500);
    expect(page.daily.readDaily().done).toEqual(["overlay", "c", "d"]);
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(page.posts.map((sent) => sent.body.dailyChanges)).toEqual([
      [{ day: DAY, add: ["c"], remove: [] }],
      [{ day: DAY, add: ["d"], remove: ["a"] }],
    ]);
    expect(page.server.daily.done).toEqual(["overlay", "c", "d"]);
  });

  it("merges a tick kept from the last visit into the account", async () => {
    const first = await openWithOverlayChange([{ status: 500 }]);
    first.daily.toggleTask("c", Date.now());
    first.target.dispatchEvent(new Event("pagehide"));
    await vi.advanceTimersByTimeAsync(10);
    first.stop();
    const next = await open([], Object.fromEntries(first.storage), { server: first.server });
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(next.server.daily.done).toEqual(["a", "overlay", "c"]);
  });
});

describe("daily ticks while servers are on different days", () => {
  const EVENING = Date.parse("2026-12-24T06:47:00Z");
  const EUROPE = "2026-12-24";
  const AMERICA = "2026-12-23";

  const openAt = async (daily: Partial<Server["daily"]>, options: { refuses?: Refuses; replies?: Reply[] } = {}) => {
    vi.setSystemTime(EVENING + pageClockAhead);
    const page = await open(options.replies, null, { server: { daily: { ...EMPTY_SERVER.daily, ...daily } }, ...options });
    const { setServer } = await import("@/app/components/server/server-store");
    const { resetHourUtc } = await import("@/lib/daily-reset");
    const shown = (server: "europe" | "america") =>
      page.daily.doneToday(page.daily.readDaily(), Date.now(), resetHourUtc(server));
    const tick = (...ids: string[]) => ids.forEach((id) => page.daily.toggleTask(id, Date.now()));
    return { ...page, setServer, shown, tick };
  };

  it.each([0, FIVE_MINUTES])("keeps the ticks of both when the Server picker changes after %i ms", async (pause) => {
    const page = await openAt({});
    page.setServer("europe");
    page.tick("water");
    await vi.advanceTimersByTimeAsync(pause);
    page.setServer("america");
    expect(page.shown("america")).toEqual([]);
    page.tick("glenn", "diy");
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(page.shown("america")).toEqual(["glenn", "diy"]);
    expect(page.shown("europe")).toEqual(["water"]);
    page.stop();
    const again = await open([], Object.fromEntries(page.storage), { server: page.server });
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    const { ticksOn } = again.daily;
    expect(ticksOn(again.daily.readDaily(), AMERICA)).toEqual(["glenn", "diy"]);
    expect(ticksOn(again.server.daily, EUROPE)).toEqual(["water"]);
    expect(again.posts).toEqual([]);
  });

  it("keeps ticks made here when a device with a fast clock saved a later day", async () => {
    const page = await openAt({ day: "2026-12-25", done: ["early"], custom: [] });
    page.setServer("america");
    page.tick("water");
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(page.shown("america")).toEqual(["water"]);
    expect(page.server.daily).toMatchObject({ day: AMERICA, done: ["water"] });
  });

  it("joins what the overlay ticked on the page's day, even when another day was changed last", async () => {
    const page = await openAt({ day: EUROPE, done: ["fish"], otherDays: [{ day: AMERICA, done: ["mail"] }] } as never);
    page.setServer("america");
    expect(page.shown("america")).toEqual(["mail"]);
    page.tick("water");
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(page.shown("america")).toEqual(["mail", "water"]);
    expect(page.shown("europe")).toEqual(["fish"]);
  });

  it("starts empty at the reset, and a tick saved late stays on the day it was made", async () => {
    const page = await openAt({});
    page.setServer("america");
    vi.setSystemTime(Date.parse("2026-12-24T10:59:59Z"));
    page.tick("late");
    vi.setSystemTime(Date.parse("2026-12-24T11:00:00Z"));
    expect(page.shown("america")).toEqual([]);
    page.tick("fresh");
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(page.shown("america")).toEqual(["fresh"]);
    expect(page.server.daily).toMatchObject({ day: "2026-12-24", done: ["fresh"] });
  });

  it("says so when the server refuses the day", async () => {
    const page = await openAt({}, { refuses: (_path, body) => (body.dailyChanges as unknown[]).length > 0 });
    page.setServer("america");
    page.tick("water");
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(page.notes).toContain("refused");
    expect(page.shown("america")).toEqual([]);
  });

  const DAY_MS = 86_400_000;
  const correctClock = () => {
    vi.setSystemTime(Date.now() - pageClockAhead);
    pageClockAhead = 0;
  };

  it("saves a good tick that waited together with one from a clock three days ahead", async () => {
    pageClockAhead = 3 * DAY_MS;
    const replies: Reply[] = Array.from({ length: 50 }, () => ({ status: 503 }));
    const page = await openAt({ day: AMERICA, done: ["mail"] }, { replies });
    page.setServer("america");
    page.tick("early");
    await vi.advanceTimersByTimeAsync(20_000);
    correctClock();
    page.tick("water");
    page.planet.setPlanetName("Clover");
    await vi.advanceTimersByTimeAsync(20_000);
    expect(page.server.daily).toEqual({ day: AMERICA, done: ["mail"], custom: [] });
    replies.length = 0;
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(page.server.daily).toEqual({ day: AMERICA, done: ["mail", "water"], custom: [] });
    expect(page.server.name).toBe("Clover");
    expect(page.shown("america")).toEqual(["mail", "water"]);
    expect(page.daily.readDaily().otherDays).toBeUndefined();
    expect(page.notes.filter((note) => note === "refusedDay")).toHaveLength(1);
    expect(page.notes).not.toContain("refused");
  });

  it("takes a tick back with the note about the clock when the clock is a day ahead", async () => {
    pageClockAhead = DAY_MS;
    const page = await openAt({});
    page.setServer("europe");
    page.tick("water");
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(page.shown("europe")).toEqual([]);
    expect(page.notes).toContain("refusedDay");
  });

  it("sends each day by itself when the server refuses the whole save", async () => {
    const page = await openAt({}, {
      refuses: (_path, body) => (body.dailyChanges as { day?: string }[]).some(({ day }) => day === EUROPE),
    });
    page.setServer("europe");
    page.tick("fish");
    page.setServer("america");
    page.tick("water");
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(page.server.daily).toMatchObject({ day: AMERICA, done: ["water"] });
    expect(page.shown("america")).toEqual(["water"]);
    expect(page.shown("europe")).toEqual([]);
    expect(page.notes).toContain("refused");
    expect(page.notes).not.toContain("refusedDay");
  });

  it("says nothing about the clock for a tick that waited since a day long over", async () => {
    const page = await openAt({});
    page.setServer("america");
    vi.stubGlobal("fetch", async (_path: string, init: RequestInit) =>
      Response.json(init.method === "GET" ? page.server : { ...page.server, refusedDays: ["2026-12-20"] }),
    );
    page.daily.writeDaily({ day: "2026-12-20", done: ["water"], custom: [] });
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(page.notes).not.toContain("refusedDay");
    expect(page.notes).not.toContain("waiting");
  });

  it("sends a tick kept in the older stored form", async () => {
    const old = { found: {}, stars: {}, details: [{ today: { day: AMERICA, done: ["water"], undone: ["mail"] } }] };
    vi.setSystemTime(EVENING);
    const page = await open([], { "mp-unsent:user-1": JSON.stringify(old) }, {
      server: { daily: { day: AMERICA, done: ["mail"], custom: [] } },
    });
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(page.server.daily).toMatchObject({ day: AMERICA, done: ["water"] });
  });
});

describe("content the server refuses", () => {
  const refusesMark = (id: string) => (path: string, body: Record<string, object>) =>
    path.endsWith("/found") && id in (body.add ?? {});

  it("saves the rest of a batch, takes the refused mark back and says so once", async () => {
    const page = await open([], null, { refuses: refusesMark("critter.bad") as Refuses });
    page.found.setFound("critter.1", "critter", true);
    page.found.setFound("critter.bad", "critter", true);
    page.found.setFound("critter.2", "critter", true);
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(Object.keys(page.server.found).sort()).toEqual(["critter.1", "critter.2"]);
    expect(Object.keys(page.found.readFound()).sort()).toEqual(["critter.1", "critter.2"]);
    expect(page.notes.filter((note) => note === "refused")).toHaveLength(1);
    expect(page.notes).not.toContain("waiting");
    const sent = page.posts.length;
    page.target.dispatchEvent(new Event("focus"));
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(page.posts).toHaveLength(sent);
  });

  it("does the same for a refused star", async () => {
    const page = await open([], null, { refuses: (path) => path.endsWith("/stars") });
    page.stars.chooseStars("critter.1", { level: 1, radiant: false });
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(paths(page.posts)).toEqual(["/found", "/stars"]);
    expect(page.stars.readStars()).toEqual({});
    expect(page.notes).toContain("refused");
  });

  it("saves the other details when one is refused, and shows what the account holds", async () => {
    const page = await open([], null, {
      server: REMOTE,
      refuses: (path, body) => path.endsWith("/planet") && (body.name as string) === "Refused",
    });
    page.planet.setPlanetName("Refused");
    page.planet.setMyPlanet("galaxy.two");
    page.player.setPlayer({ ...REMOTE_PLAYER, name: "New" } as never);
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(page.server).toMatchObject({ name: "Far away", galaxy: "galaxy.two", player: { name: "New" } });
    expect(page.planet.readPlanetName()).toBe("Far away");
    expect(page.notes).toContain("refused");
    const sent = page.posts.length;
    expect(sent).toBeLessThanOrEqual(4);
    page.target.dispatchEvent(new Event("focus"));
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(page.posts).toHaveLength(sent);
  });
});
