import { readFileSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { editorApi } from "@/lib/editor-api";
import { disablePush, enablePush, pushStatus } from "./push";

const endpoint = "https://fcm.googleapis.com/fcm/send/abc";
const steps: string[] = [];
const subscription = {
  endpoint,
  getKey: () => new Uint8Array([1, 2, 3]).buffer,
  unsubscribe: async () => {
    steps.push("browser unsubscribe");
    return true;
  },
};
const registration = {
  pushManager: { getSubscription: async () => subscription, subscribe: async () => subscription },
};

beforeEach(() => {
  steps.length = 0;
  const Notification = {
    permission: "default",
    requestPermission: async () => {
      steps.push("ask permission");
      return "granted";
    },
  };
  vi.stubGlobal("window", { PushManager: {}, Notification, atob, btoa });
  vi.stubGlobal("Notification", Notification);
  vi.stubGlobal("navigator", {
    serviceWorker: {
      getRegistration: async () => registration,
      register: async () => registration,
      ready: Promise.resolve(registration),
    },
  });
  vi.spyOn(editorApi, "pushState").mockImplementation(async () => {
    steps.push("load state");
    return { available: true, publicKey: "AQID", endpoints: [], marketEndpoints: [endpoint] };
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("reset reminders on this device", () => {
  it("keeps the browser subscription while market alerts still use it", async () => {
    const remove = vi.spyOn(editorApi, "pushUnsubscribe").mockResolvedValue({ subscribed: true });
    expect(await disablePush()).toBe("off");
    expect(remove).toHaveBeenCalledWith(endpoint, "reset");
    expect(steps).toEqual([]);
  });

  it("drops the browser subscription when nothing uses it any more", async () => {
    vi.spyOn(editorApi, "pushUnsubscribe").mockResolvedValue({ subscribed: false });
    expect(await disablePush()).toBe("off");
    expect(steps).toEqual(["browser unsubscribe"]);
  });

  it("asks for permission before any network call and turns on the reset topic", async () => {
    const add = vi.spyOn(editorApi, "pushSubscribe").mockResolvedValue({ subscribed: true });
    expect(await enablePush("fra", 22)).toBe("on");
    expect(steps).toEqual(["ask permission", "load state"]);
    expect(add).toHaveBeenCalledWith(
      expect.objectContaining({ endpoint, topic: "reset", resetHour: 22, locale: "fra" }),
    );
  });

  it("is off when the device only gets market alerts", async () => {
    expect(await pushStatus()).toBe("off");
  });
});

describe("service worker", () => {
  const shown = async (message: object) => {
    const handlers: Record<string, (event: object) => void> = {};
    const tags: string[] = [];
    const self = {
      addEventListener: (name: string, handler: (event: object) => void) => {
        handlers[name] = handler;
      },
      registration: {
        showNotification: async (_title: string, options: { tag: string }) => tags.push(options.tag),
      },
    };
    runInNewContext(readFileSync(join(process.cwd(), "public/sw.js"), "utf8"), { self });
    handlers.push({ data: { json: () => message }, waitUntil: () => {} });
    return tags;
  };

  it("gives other notifications their own tag so they do not replace the reset one", async () => {
    expect(await shown({ title: "Daily reset" })).toEqual(["daily-reset"]);
    expect(await shown({ title: "Prices", tag: "market" })).toEqual(["market"]);
  });
});
