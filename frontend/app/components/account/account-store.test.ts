import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const me = vi.fn();

vi.mock("@/lib/editor-api", () => {
  class ApiError extends Error {
    status: number;
    constructor(status: number) {
      super(String(status));
      this.status = status;
    }
  }
  return {
    ApiError,
    editorApi: { me: (...args: unknown[]) => me(...args), signOut: vi.fn() },
    setCsrfToken: vi.fn(),
  };
});

const user = { user: { id: "1", username: "pat" }, csrfToken: "t" };

function stubBrowser(cookie: string, hint: string | null) {
  const storage = new Map<string, string>();
  if (hint) storage.set("mp-signed-in", hint);
  const doc = { cookie };
  Object.defineProperty(doc, "cookie", {
    get: () => cookie,
    set: (value: string) => {
      if (value.includes("Max-Age=0")) cookie = "";
    },
  });
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => void storage.set(key, value),
      removeItem: (key: string) => void storage.delete(key),
    },
  });
  return { storage, cookie: () => cookie };
}

async function load() {
  vi.resetModules();
  const store = await import("./account-store");
  const api = await import("@/lib/editor-api");
  return { store, ApiError: api.ApiError as unknown as new (status: number) => Error };
}

async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe("account store", () => {
  beforeEach(() => me.mockReset());
  afterEach(() => vi.unstubAllGlobals());

  it("does not ask without a hint or marker", async () => {
    stubBrowser("", null);
    const { store } = await load();
    store.askAccount(false);
    expect(me).not.toHaveBeenCalled();
  });

  it("asks when only the marker is present and turns it into the hint", async () => {
    const browser = stubBrowser("a=b; mp_signed_in=1", null);
    me.mockResolvedValue(user);
    const { store } = await load();
    store.askAccount(false);
    await settle();
    expect(me).toHaveBeenCalledTimes(1);
    expect(store.currentAccount().status).toBe("signedIn");
    expect(browser.storage.get("mp-signed-in")).toBe("1");
    expect(browser.cookie()).toBe("");
  });

  it("clears the hint and marker on a 401", async () => {
    const browser = stubBrowser("mp_signed_in=1", "1");
    const { store, ApiError } = await load();
    me.mockImplementationOnce(() => Promise.reject(new ApiError(401)));
    store.askAccount(false);
    await settle();
    expect(store.currentAccount().status).toBe("signedOut");
    expect(browser.storage.has("mp-signed-in")).toBe(false);
    expect(browser.cookie()).toBe("");
    store.askAccount(false);
    await settle();
    expect(me.mock.calls.length).toBe(1);
  });

  it("retries after a failure that is not a 401", async () => {
    stubBrowser("", "1");
    const { store, ApiError } = await load();
    me.mockImplementationOnce(() => Promise.reject(new ApiError(502)));
    store.askAccount(false);
    await settle();
    expect(store.currentAccount().status).toBe("unavailable");
    me.mockResolvedValue(user);
    store.askAccount(false);
    await settle();
    expect(me).toHaveBeenCalledTimes(2);
    expect(store.currentAccount().status).toBe("signedIn");
  });
});
