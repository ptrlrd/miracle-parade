import { afterEach, describe, expect, it, vi } from "vitest";
import eng from "@/messages/eng.json";
import {
  BACKGROUND_STORAGE_KEY,
  DEFAULT_BACKGROUND,
  PHOTO_BACKGROUNDS,
  isBackgroundId,
  paintBackground,
  readBackground,
  seeded,
  writeBackground,
} from "./passport-backgrounds";
import { PHOTO_SIZE } from "./passport-photo";

function mockContext() {
  const calls: string[] = [];
  const gradient = { addColorStop: () => undefined };
  const target: Record<string, unknown> = {};
  const context = new Proxy(target, {
    get(_, name: string) {
      if (name === "createLinearGradient" || name === "createRadialGradient") {
        return () => {
          calls.push(name);
          return gradient;
        };
      }
      return (...args: unknown[]) => {
        calls.push(`${name}:${args.join(",")}`);
      };
    },
    set: () => true,
  });
  return { context: context as unknown as CanvasRenderingContext2D, calls };
}

function storageStub(initial: Record<string, string> = {}, blocked = false) {
  const store = { ...initial };
  const storage = {
    getItem: (key: string) => {
      if (blocked) throw new Error("blocked");
      return store[key] ?? null;
    },
    setItem: (key: string, value: string) => {
      if (blocked) throw new Error("blocked");
      store[key] = value;
    },
  };
  vi.stubGlobal("window", { localStorage: storage });
  return store;
}

afterEach(() => vi.unstubAllGlobals());

describe("photo background registry", () => {
  it("offers eight backgrounds with unique ids and Sky first", () => {
    const ids = PHOTO_BACKGROUNDS.map((entry) => entry.id);
    expect(ids).toHaveLength(8);
    expect(new Set(ids).size).toBe(8);
    expect(DEFAULT_BACKGROUND).toBe("sky");
    expect(ids[0]).toBe("sky");
  });

  it("has an English name for every background", () => {
    const names = eng.marketBoard.card.booth.background as Record<string, string>;
    for (const entry of PHOTO_BACKGROUNDS) expect(names[entry.id]).toBeTruthy();
  });

  it("paints every background at the photo size without throwing", () => {
    for (const entry of PHOTO_BACKGROUNDS) {
      const { context, calls } = mockContext();
      expect(() => paintBackground(entry.id, context, PHOTO_SIZE.width, PHOTO_SIZE.height)).not.toThrow();
      expect(calls.length).toBeGreaterThan(2);
    }
  });

  it("paints the same background identically every time", () => {
    for (const entry of PHOTO_BACKGROUNDS) {
      const first = mockContext();
      const second = mockContext();
      paintBackground(entry.id, first.context, 360, 504);
      paintBackground(entry.id, second.context, 360, 504);
      expect(second.calls).toEqual(first.calls);
    }
  });

  it("paints nothing for an empty or negative size", () => {
    for (const entry of PHOTO_BACKGROUNDS) {
      for (const [width, height] of [[0, 100], [-5, 100], [100, 0], [Number.NaN, 100]]) {
        const { context, calls } = mockContext();
        expect(() => paintBackground(entry.id, context, width, height)).not.toThrow();
        expect(calls.filter((call) => call.startsWith("fill"))).toEqual([]);
      }
    }
  });

  it("draws stars from a fixed seed", () => {
    const run = (seed: number) => {
      const next = seeded(seed);
      return [next(), next(), next()];
    };
    expect(run(4207)).toEqual(run(4207));
    expect(run(4207)).not.toEqual(run(9113));
  });
});

describe("stored background choice", () => {
  it("falls back to Sky when nothing or something unknown is stored", () => {
    storageStub();
    expect(readBackground()).toBe("sky");
    storageStub({ [BACKGROUND_STORAGE_KEY]: "volcano" });
    expect(readBackground()).toBe("sky");
  });

  it("remembers a valid choice", () => {
    const store = storageStub();
    writeBackground("meadow");
    expect(store[BACKGROUND_STORAGE_KEY]).toBe("meadow");
    expect(readBackground()).toBe("meadow");
    expect(isBackgroundId("meadow")).toBe(true);
    expect(isBackgroundId(3)).toBe(false);
  });

  it("never throws when storage is blocked", () => {
    storageStub({}, true);
    expect(readBackground()).toBe("sky");
    expect(() => writeBackground("dawn")).not.toThrow();
  });
});
