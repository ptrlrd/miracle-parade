import { AsyncLocalStorage } from "node:async_hooks";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const MINUTE = 60_000;
const DAILY = { day: "", done: [] as string[], custom: [] as string[] };
const PLAYER_A = { name: "Player A", uid: "123456789", server: "europe", starCode: "EUR-AAAA1111", neighbor: "" };
const EMPTY = { name: "", uid: "", server: "", starCode: "", neighbor: "" };

interface Planet {
  name: string;
  galaxy: string;
  found: Record<string, string>;
  stars: Record<string, { level: number; radiant: boolean }>;
  daily: typeof DAILY;
  character?: { pieces: Record<string, number> };
  player?: Record<string, string>;
}

interface Sent {
  as: string | null;
  path: string;
  status: number;
  body: Record<string, unknown>;
}

const planet = (own: Partial<Planet> = {}): Planet => ({
  name: "",
  galaxy: "",
  found: {},
  stars: {},
  daily: DAILY,
  ...own,
});

const here = new AsyncLocalStorage<EventTarget & { document: EventTarget }>();

function world(accounts: Record<string, Planet>) {
  const storage = new Map<string, string>();
  const tabs = new Set<EventTarget>();
  const posts: Sent[] = [];
  const down = { posts: false, reads: false, token: false };
  const stuck = { writes: [] as string[], removals: [] as string[] };
  let cookie: { user: string; csrf: string } | null = null;
  let sessions = 0;

  const tell = (key: string, newValue: string | null) => {
    const from = here.getStore();
    for (const tab of tabs) {
      if (tab !== from) tab.dispatchEvent(Object.assign(new Event("storage"), { key, newValue }));
    }
  };
  const localStorage = {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (stuck.writes.includes(key)) throw new Error("QuotaExceededError");
      if (storage.get(key) === value) return;
      storage.set(key, value);
      tell(key, value);
    },
    removeItem: (key: string) => {
      if (stuck.removals.includes(key)) throw new Error("SecurityError");
      if (storage.delete(key)) tell(key, null);
    },
  };

  const answer = (path: string, init: RequestInit): Response => {
    if (!cookie) return new Response("{}", { status: 401 });
    const mine = accounts[cookie.user];
    if (init.method === "GET") {
      if (down.reads) return new Response("{}", { status: 503 });
      if (path === "/api/me") return Response.json({ user: { id: cookie.user }, csrfToken: cookie.csrf });
      return Response.json({ user: cookie.user, ...mine });
    }
    if (down.token || (init.headers as Record<string, string>)["x-csrf-token"] !== cookie.csrf) {
      return new Response("{}", { status: 403 });
    }
    if (path === "/api/auth/logout") {
      cookie = null;
      return new Response(null, { status: 204 });
    }
    if (down.posts) return new Response("{}", { status: 503 });
    const body = JSON.parse(String(init.body));
    if (path.endsWith("/found")) {
      for (const id of body.remove) delete mine.found[id];
      Object.assign(mine.found, body.add);
      return Response.json({ found: mine.found });
    }
    if (path.endsWith("/stars")) {
      Object.assign(mine.stars, body.set, body.merge);
      return Response.json({ stars: mine.stars });
    }
    Object.assign(mine, body);
    return Response.json(mine);
  };

  vi.stubGlobal("fetch", async (path: string, init: RequestInit) => {
    const as = cookie?.user ?? null;
    const response = answer(path, init);
    if (init.method === "POST" && path !== "/api/auth/logout") {
      posts.push({ as, path, status: response.status, body: JSON.parse(String(init.body)) });
    }
    return response;
  });

  const setTimer = globalThis.setTimeout;
  vi.stubGlobal("setTimeout", (run: () => void, delay?: number) => setTimer(AsyncLocalStorage.bind(run), delay));
  Object.defineProperty(globalThis, "window", { configurable: true, get: () => here.getStore() });
  Object.defineProperty(globalThis, "document", { configurable: true, get: () => here.getStore()?.document });

  const signIn = (user: string) => {
    sessions += 1;
    cookie = { user, csrf: `csrf-${sessions}` };
    storage.set("mp-signed-in", "1");
  };

  const open = async () => {
    const document = Object.assign(new EventTarget(), { visibilityState: "visible", cookie: "" });
    const window = Object.assign(new EventTarget(), { localStorage, document });
    const heard: { target: EventTarget; type: string; listener: EventListener }[] = [];
    for (const target of [window, document]) {
      const add = target.addEventListener.bind(target);
      target.addEventListener = ((type: string, listener: EventListener) => {
        const bound = AsyncLocalStorage.bind(listener);
        heard.push({ target, type, listener });
        add(type, (event: Event) => {
          if (heard.some((each) => each.target === target && each.type === type && each.listener === listener)) {
            here.run(window, () => bound(event));
          }
        });
      }) as typeof target.addEventListener;
      target.removeEventListener = ((type: string, listener: EventListener) => {
        const at = heard.findIndex(
          (each) => each.target === target && each.type === type && each.listener === listener,
        );
        if (at >= 0) heard.splice(at, 1);
      }) as typeof target.removeEventListener;
    }
    tabs.add(window);
    const notes: (string | null)[] = [];
    return here.run(window, async () => {
      vi.resetModules();
      const account = await import("./account-store");
      const { followAccount } = await import("./planet-follow");
      const stores = {
        found: await import("@/app/components/found/found-store"),
        stars: await import("@/app/components/found/stars-store"),
        planet: await import("@/app/components/planet/my-planet"),
        daily: await import("@/app/components/daily/daily-store"),
        character: await import("@/app/components/character/character-store"),
        player: await import("./player-store"),
      };
      account.askAccount(false);
      const stop = followAccount((shown) => notes.push(shown));
      await vi.advanceTimersByTimeAsync(10);
      const run = <T>(work: () => T): T => here.run(window, work);
      return {
        notes,
        account: () => run(() => account.currentAccount()),
        make: (work: (all: typeof stores) => void) => run(() => work(stores)),
        shown: () =>
          run(() => ({
            name: stores.planet.readPlanetName(),
            galaxy: stores.planet.readMyPlanet(),
            found: Object.keys(stores.found.readFound()).sort(),
            stars: Object.keys(stores.stars.readStars()).sort(),
            tasks: stores.daily.readDaily().custom,
            look: stores.character.readCharacter()?.pieces ?? null,
            player: stores.player.readPlayer(),
          })),
        signOut: async () => {
          const leaving = run(() => account.signOut());
          await vi.advanceTimersByTimeAsync(100);
          await leaving;
        },
        event: (type: string) => window.dispatchEvent(new Event(type)),
        close: () => {
          run(stop);
          tabs.delete(window);
        },
      };
    });
  };

  const sentAs = (user: string) => posts.filter((sent) => sent.as === user);
  return {
    storage,
    accounts,
    posts,
    down,
    stuck,
    signIn,
    open,
    sentAs,
    expire: () => (cookie = null),
    kept: () => JSON.stringify([...storage]),
    renewToken: () => {
      if (cookie) cookie = { ...cookie, csrf: `csrf-renewed-${posts.length}` };
    },
  };
}

type Tab = Awaited<ReturnType<ReturnType<typeof world>["open"]>>;

const NOTHING = { name: "", galaxy: "", found: [], stars: [], tasks: [], look: null, player: EMPTY };

const fillIn = (tab: Tab) =>
  tab.make(({ found, stars, planet: place, daily, character, player }) => {
    stars.chooseStars("critter.a1", { level: 2, radiant: false });
    found.setFound("neighbor.a2", "neighbor", true);
    place.setPlanetName("Planet A");
    place.setMyPlanet("planetoid.a");
    daily.addCustomTask("Task A");
    character.setCharacter({ pieces: { hair: 60204 } });
    player.setPlayer(PLAYER_A as never);
  });

const FILLED = {
  name: "Planet A",
  galaxy: "planetoid.a",
  found: ["critter.a1", "neighbor.a2"],
  stars: ["critter.a1"],
  tasks: ["Task A"],
  look: { hair: 60204 },
  player: PLAYER_A,
};

const B_START = { name: "Planet B", found: { "critter.b1": "critter" }, player: { ...EMPTY, uid: "987654321" } };
const B_SHOWN = { ...NOTHING, name: "Planet B", found: ["critter.b1"], player: { ...EMPTY, uid: "987654321" } };

const settle = () => vi.advanceTimersByTimeAsync(5 * MINUTE);

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(globalThis, "window");
  Reflect.deleteProperty(globalThis, "document");
});

describe("a second account on the same browser", () => {
  it.each([
    ["everything saved, no sign-out", false, false],
    ["everything saved, signed out", false, true],
    ["unsent changes, no sign-out", true, false],
    ["unsent changes, signed out", true, true],
  ])("never receives anything of the first one: %s", async (_name, unsent, leaves) => {
    const net = world({ a: planet(), b: planet(structuredClone(B_START)) });
    net.signIn("a");
    const first = await net.open();
    net.down.posts = unsent;
    fillIn(first);
    await vi.advanceTimersByTimeAsync(2000);
    if (leaves) {
      await first.signOut();
      expect(first.shown()).toEqual(NOTHING);
      expect(first.notes.filter((note) => note === "profileLost")).toHaveLength(unsent ? 1 : 0);
      expect(net.kept()).not.toMatch(/123456789|EUR-AAAA1111|Player A/);
    }
    first.close();
    net.down.posts = false;
    net.signIn("b");

    const second = await net.open();
    await settle();
    expect(second.shown()).toEqual(B_SHOWN);
    expect(second.notes).not.toContain("profileLost");
    expect(net.kept()).not.toMatch(/123456789|EUR-AAAA1111|Player A/);
    expect(net.sentAs("b")).toEqual([]);
    second.make(({ found }) => found.setFound("critter.b2", "critter", true));
    await settle();
    expect(net.sentAs("b").map((sent) => sent.body)).toEqual([{ add: { "critter.b2": "critter" }, remove: [] }]);
    await second.signOut();
    second.close();

    net.signIn("a");
    const back = await net.open();
    await settle();
    expect(back.shown()).toEqual(unsent ? { ...FILLED, player: EMPTY } : FILLED);
    expect(net.accounts.a).toMatchObject({
      name: "Planet A",
      found: { "critter.a1": "critter", "neighbor.a2": "neighbor" },
    });
    expect(net.accounts.a.player).toEqual(unsent ? EMPTY : PLAYER_A);
    expect(Object.keys(net.accounts.a.found)).toHaveLength(2);
    expect([...net.storage.keys()].filter((key) => key.startsWith("mp-unsent"))).toEqual([]);
  });

  it("shows nothing of the first account while the second one cannot be read, and merges later changes", async () => {
    const net = world({ a: planet(), b: planet(structuredClone(B_START)) });
    net.signIn("a");
    const first = await net.open();
    fillIn(first);
    await settle();
    first.close();
    net.signIn("b");
    const second = await net.open();
    second.close();
    net.storage.set("mp-sync", JSON.stringify({ user: "a", dirty: true }));
    net.storage.set("mp-player", JSON.stringify(PLAYER_A));
    const again = await net.open();
    net.down.reads = true;
    expect(again.shown().player).toEqual(B_SHOWN.player);
    again.make(({ planet: place }) => place.setPlanetName("Renamed B"));
    net.down.reads = false;
    await settle();
    expect(net.accounts.b).toMatchObject({ name: "Renamed B", player: B_START.player });
  });

  it("sends what the first account cleared, and leaves what changed on another device", async () => {
    const start = { name: "Planet A", galaxy: "planetoid.a", found: { "critter.a1": "critter" }, player: PLAYER_A };
    const net = world({ a: planet(structuredClone(start)), b: planet() });
    net.signIn("a");
    const first = await net.open();
    net.down.posts = true;
    first.make(({ found, planet: place }) => {
      place.setPlanetName("");
      found.setFound("critter.a1", "critter", false);
    });
    await vi.advanceTimersByTimeAsync(2000);
    await first.signOut();
    first.close();
    net.down.posts = false;
    net.signIn("b");
    (await net.open()).close();
    net.accounts.a.galaxy = "planetoid.elsewhere";
    net.signIn("a");
    const back = await net.open();
    await settle();
    expect(net.accounts.a).toMatchObject({ name: "", galaxy: "planetoid.elsewhere", found: {}, player: PLAYER_A });
    expect(back.shown()).toMatchObject({ name: "", galaxy: "planetoid.elsewhere", found: [] });
  });
});

describe("changes made while signed out", () => {
  it("go to the first account that signs in, and not to the next one", async () => {
    const net = world({ a: planet({ galaxy: "planetoid.kept" }), b: planet() });
    const visitor = await net.open();
    visitor.make(({ daily, character, found }) => {
      daily.addCustomTask("Before signing in");
      character.setCharacter({ pieces: { hair: 1 } });
      found.setFound("critter.v", "critter", true);
    });
    await settle();
    expect(net.posts).toEqual([]);
    visitor.close();
    net.signIn("a");
    const first = await net.open();
    await settle();
    expect(net.accounts.a).toMatchObject({
      galaxy: "planetoid.kept",
      found: { "critter.v": "critter" },
      daily: { custom: ["Before signing in"] },
      character: { pieces: { hair: 1 } },
    });
    await first.signOut();
    first.close();
    net.signIn("b");
    const second = await net.open();
    await settle();
    expect(second.shown()).toEqual(NOTHING);
    expect(net.sentAs("b")).toEqual([]);
  });

  it("made after a sign-out are the visitor's own and leave the kept changes of the last account alone", async () => {
    const net = world({ a: planet(), b: planet() });
    net.signIn("a");
    const first = await net.open();
    net.down.posts = true;
    fillIn(first);
    await vi.advanceTimersByTimeAsync(2000);
    await first.signOut();
    net.down.posts = false;
    first.make(({ daily }) => daily.addCustomTask("Visitor task"));
    first.close();
    net.signIn("b");
    const second = await net.open();
    await settle();
    expect(second.shown()).toEqual({ ...NOTHING, tasks: ["Visitor task"] });
    await second.signOut();
    second.close();
    net.signIn("a");
    const back = await net.open();
    await settle();
    expect(back.shown()).toEqual({ ...FILLED, player: EMPTY });
  });
});

describe("a session that ran out", () => {
  it("hides the player details, drops an unsent one with a note and gives the saved ones back on the next sign-in", async () => {
    const net = world({ a: planet(), b: planet() });
    net.signIn("a");
    const first = await net.open();
    fillIn(first);
    await settle();
    net.down.posts = true;
    first.make(({ player }) => player.setPlayer({ ...PLAYER_A, name: "New name" } as never));
    net.storage.set("mp-market", JSON.stringify({ starCode: "EUR-AAAA1111", server: "europe", name: "Player A", token: "t", recent: ["x"] }));
    first.close();
    net.expire();
    const visitor = await net.open();
    expect(visitor.account().status).toBe("signedOut");
    expect(visitor.shown()).toEqual({ ...FILLED, player: EMPTY });
    expect(JSON.parse(net.storage.get("mp-market")!)).toEqual({ starCode: "", server: "", name: "", token: "t", recent: ["x"] });
    expect(visitor.notes.filter((note) => note === "profileLost")).toHaveLength(1);
    expect(net.kept()).not.toMatch(/123456789|EUR-AAAA1111|New name/);
    visitor.close();
    net.down.posts = false;
    net.signIn("a");
    const back = await net.open();
    await settle();
    expect(back.shown()).toEqual(FILLED);
    expect(back.notes).not.toContain("profileLost");
    expect(net.accounts.a.player).toEqual(PLAYER_A);
  });
});

describe("a refused session", () => {
  const mark = (tab: Tab, id: string) => tab.make(({ found }) => found.setFound(id, "critter", true));

  it("stops after a 401, says the changes are unsaved, and sends them after the next sign-in", async () => {
    const net = world({ a: planet() });
    net.signIn("a");
    const tab = await net.open();
    net.expire();
    mark(tab, "critter.a1");
    await settle();
    expect(net.posts.map((sent) => sent.status)).toEqual([401]);
    expect(tab.account().status).toBe("signedOut");
    expect(tab.notes.at(-1)).toBe("signedOut");
    tab.event("focus");
    tab.event("online");
    await settle();
    expect(net.posts).toHaveLength(1);
    tab.close();
    net.signIn("a");
    const back = await net.open();
    await settle();
    expect(net.accounts.a.found).toEqual({ "critter.a1": "critter" });
    expect(back.notes.at(-1)).toBeNull();
  });

  it("clears the browser when signing out of a session that already ended", async () => {
    const net = world({ a: planet() });
    net.signIn("a");
    const tab = await net.open();
    fillIn(tab);
    await settle();
    net.expire();
    await tab.signOut();
    expect(tab.account().status).toBe("signedOut");
    expect(tab.shown()).toEqual(NOTHING);
  });

  it("fetches a fresh token once after a 403 and sends again", async () => {
    const net = world({ a: planet() });
    net.signIn("a");
    const tab = await net.open();
    net.renewToken();
    mark(tab, "critter.a1");
    await settle();
    expect(net.posts.map((sent) => sent.status)).toEqual([403, 200]);
    expect(tab.notes).not.toContain("stopped");
  });

  it("stops after a second 403 and says so until the next visit", async () => {
    const net = world({ a: planet() });
    net.signIn("a");
    const tab = await net.open();
    net.down.token = true;
    mark(tab, "critter.a1");
    await settle();
    tab.event("focus");
    tab.event("online");
    mark(tab, "critter.a2");
    await settle();
    expect(net.posts.map((sent) => sent.status)).toEqual([403, 403]);
    expect(tab.notes.at(-1)).toBe("stopped");
    tab.close();
    net.down.token = false;
    const next = await net.open();
    await settle();
    expect(Object.keys(net.accounts.a.found)).toEqual(["critter.a1", "critter.a2"]);
    expect(next.notes.at(-1)).toBeNull();
  });

  it("keeps retrying slowly when the account cannot be checked after a 403", async () => {
    const net = world({ a: planet() });
    net.signIn("a");
    const tab = await net.open();
    net.renewToken();
    net.down.reads = true;
    mark(tab, "critter.a1");
    await vi.advanceTimersByTimeAsync(20_000);
    expect(tab.account().status).toBe("signedIn");
    expect(tab.notes.at(-1)).toBe("waiting");
    net.down.reads = false;
    await settle();
    expect(net.accounts.a.found).toEqual({ "critter.a1": "critter" });
    expect(tab.notes.at(-1)).toBeNull();
  });
});

describe("a browser that refuses to clear the stored data", () => {
  const STORES = ["mp-found", "mp-found-pending", "mp-stars", "mp-stars-pending", "mp-daily", "mp-planet", "mp-planet-name", "mp-character", "mp-player"];

  const signedOutWith = async (part: "writes" | "removals", keys: string[]) => {
    const net = world({ a: planet(), b: planet(structuredClone(B_START)) });
    net.signIn("a");
    const first = await net.open();
    fillIn(first);
    await settle();
    net.stuck[part] = keys;
    await first.signOut();
    first.close();
    return net;
  };

  it("still clears everything when nothing can be written", async () => {
    const net = await signedOutWith("writes", [...STORES, "mp-sync"]);
    expect([...net.storage.keys()].filter((key) => [...STORES, "mp-sync"].includes(key))).toEqual([]);
    net.stuck.writes = [];
    net.signIn("b");
    const second = await net.open();
    await settle();
    expect(second.shown()).toEqual(B_SHOWN);
    expect(net.sentAs("b")).toEqual([]);
  });

  it("keeps the leftovers under their owner, and never lets the next account adopt them", async () => {
    const net = await signedOutWith("removals", ["mp-found", "mp-daily"]);
    net.stuck.writes = ["mp-found", "mp-daily"];
    expect(JSON.parse(net.storage.get("mp-sync")!).user).toBe("a");
    net.signIn("b");
    const second = await net.open();
    await settle();
    expect(net.sentAs("b")).toEqual([]);
    expect(net.accounts.b).toEqual(planet(structuredClone(B_START)));
    expect(JSON.parse(net.storage.get("mp-sync")!).user).toBe("a");

    net.stuck.writes = [];
    net.stuck.removals = [];
    second.event("focus");
    await settle();
    expect(second.shown()).toEqual(B_SHOWN);
    expect(net.sentAs("b")).toEqual([]);
  });

  it("does not send the half cleared state when the owner comes back", async () => {
    const net = await signedOutWith("removals", ["mp-found"]);
    net.stuck.removals = [];
    const before = structuredClone(net.accounts.a);
    const sent = net.posts.length;
    net.signIn("a");
    const back = await net.open();
    await settle();
    expect(back.shown()).toEqual(FILLED);
    expect(net.accounts.a).toEqual(before);
    expect(net.posts).toHaveLength(sent);
  });
});

describe("two tabs", () => {
  it("move to the new account together, without mixing the two", async () => {
    const net = world({ a: planet(), b: planet(structuredClone(B_START)) });
    net.signIn("a");
    const old = await net.open();
    net.down.posts = true;
    fillIn(old);
    await vi.advanceTimersByTimeAsync(2000);
    net.signIn("b");
    const fresh = await net.open();
    net.down.posts = false;
    await vi.advanceTimersByTimeAsync(100);
    expect(old.account()).toMatchObject({ status: "signedIn", me: { user: { id: "b" } } });
    expect(old.shown()).toEqual(B_SHOWN);
    old.make(({ found }) => found.setFound("critter.b2", "critter", true));
    fresh.make(({ found }) => found.setFound("critter.b3", "critter", true));
    await settle();
    expect(Object.keys(net.accounts.b.found).sort()).toEqual(["critter.b1", "critter.b2", "critter.b3"]);
    expect(net.accounts.b.name).toBe("Planet B");
    expect(net.accounts.a.found).toEqual({});
    old.close();
    await fresh.signOut();
    net.signIn("a");
    const back = await net.open();
    await settle();
    expect(back.shown()).toEqual({ ...FILLED, player: EMPTY });
  });

  it("never sends the first account's changes with the second one's sign-in, even before that tab noticed", async () => {
    const net = world({ a: planet(), b: planet() });
    net.signIn("a");
    const old = await net.open();
    fillIn(old);
    net.signIn("b");
    await settle();
    expect(net.sentAs("b").filter((sent) => sent.status === 200)).toEqual([]);
    expect(net.accounts.b).toEqual(planet());
  });

  it("sign out together", async () => {
    const net = world({ a: planet() });
    net.signIn("a");
    const one = await net.open();
    const two = await net.open();
    fillIn(one);
    await settle();
    expect(two.shown()).toEqual(FILLED);
    await one.signOut();
    await vi.advanceTimersByTimeAsync(100);
    expect(two.account().status).toBe("signedOut");
    expect(two.shown()).toEqual(NOTHING);
  });

  it("pick up a sign-in made in another tab", async () => {
    const net = world({ a: planet({ name: "Planet A" }) });
    const waiting = await net.open();
    expect(waiting.account().status).toBe("idle");
    net.signIn("a");
    await net.open();
    await vi.advanceTimersByTimeAsync(100);
    expect(waiting.account().status).toBe("signedIn");
    expect(waiting.shown().name).toBe("Planet A");
  });
});
