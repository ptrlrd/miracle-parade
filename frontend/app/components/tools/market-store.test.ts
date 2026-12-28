import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MARKET_MEMORY_KEY } from "./market-identity";

function browser() {
  const storage = new Map<string, string>();
  let last: Promise<unknown> = Promise.resolve();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => void storage.set(key, value),
    },
    dispatchEvent: () => true,
  });
  vi.stubGlobal("navigator", {
    locks: {
      request: (_name: string, work: () => Promise<unknown>) => {
        const turn = last.then(work);
        last = turn.catch(() => undefined);
        return turn;
      },
    },
  });
  return storage;
}

describe("sharedDeviceKey", () => {
  let storage: Map<string, string>;
  let store: typeof import("./market-store");
  beforeEach(async () => {
    storage = browser();
    vi.resetModules();
    store = await import("./market-store");
  });
  afterEach(() => vi.unstubAllGlobals());

  it("makes one key for two tabs that start together and stores it first", async () => {
    let made = 0;
    const issue = vi.fn(async () => {
      await Promise.resolve();
      made += 1;
      return `key-${made}`;
    });
    const keys = await Promise.all([store.sharedDeviceKey(issue), store.sharedDeviceKey(issue)]);
    expect(keys).toEqual(["key-1", "key-1"]);
    expect(issue).toHaveBeenCalledTimes(1);
    expect(store.readMarketToken()).toBe("key-1");
  });

  it("uses the key that a passport already left on the device", async () => {
    storage.set(MARKET_MEMORY_KEY, JSON.stringify({ token: "passport-key", starCode: "USA-1234ABCD" }));
    const issue = vi.fn(async () => "new-key");
    expect(await store.sharedDeviceKey(issue)).toBe("passport-key");
    expect(issue).not.toHaveBeenCalled();
  });

  it("keeps the key another tab stored meanwhile when the browser has no locks", async () => {
    vi.stubGlobal("navigator", {});
    const key = await store.sharedDeviceKey(async () => {
      storage.set(MARKET_MEMORY_KEY, JSON.stringify({ token: "other-tab" }));
      return "mine";
    });
    expect(key).toBe("other-tab");
  });
});
