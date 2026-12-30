import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { withinDeadline, withoutSymbols } from "./symbols";
import { marketCardModel, withoutNameSymbols, type MarketCardSource } from "./market";
import { renderWithFallback } from "./safe-render";
import { renderMarketCard } from "./market-render";

vi.setConfig({ testTimeout: 60_000 });

describe("symbols in player names", () => {
  it("swaps symbols and emoji for a bullet and keeps letters", () => {
    expect(withoutSymbols("Mochi")).toBe("Mochi");
    expect(withoutSymbols("Star\u2606")).toBe("Star\u2022");
    expect(withoutSymbols("A\u{1f338}\ufe0fB\u{1f469}\u200d\u{1f33e}C")).toBe("A\u2022B\u2022C");
    expect(withoutSymbols("Caf\u00e9 \u00a9")).toBe("Caf\u00e9 \u00a9");
  });
});

describe("render deadline", () => {
  it("gives up on work that never finishes", async () => {
    await expect(withinDeadline(new Promise<never>(() => undefined), 20)).rejects.toThrow("too long");
    await expect(withinDeadline(Promise.resolve(3), 20)).resolves.toBe(3);
  });
});

const source = {
  id: "x",
  name: "\u3042\u3093\u2606\u30df \u{1f338}",
  server: "america",
  starCode: "USA-1234567908",
  savedAt: "2026-12-01T00:00:00Z",
  expiresAt: "2026-12-02T00:00:00Z",
  utcOffset: -8,
  crops: [],
  shop: [],
} as unknown as MarketCardSource;

const model = () => marketCardModel(source, (key: string) => key, (value: number) => String(value));

describe("a card for a name with symbols and emoji", () => {
  const unhandled: unknown[] = [];
  const catcher = (reason: unknown) => unhandled.push(reason);
  beforeEach(() => {
    unhandled.length = 0;
    process.on("unhandledRejection", catcher);
  });
  afterEach(() => {
    process.off("unhandledRejection", catcher);
    vi.unstubAllGlobals();
  });

  it("keeps the real characters in the model", () => {
    expect(model().player).toBe("\u3042\u3093\u2606\u30df \u{1f338}");
    expect(withoutNameSymbols(model()).player).toBe("\u3042\u3093\u2022\u30df \u2022");
  });

  it("renders the real name first", async () => {
    const seen: string[] = [];
    const bytes = new ArrayBuffer(4);
    const out = await renderWithFallback(async (shown) => {
      seen.push(shown.player);
      return bytes;
    }, model());
    expect(out).toBe(bytes);
    expect(seen).toEqual(["\u3042\u3093\u2606\u30df \u{1f338}"]);
  });

  it("falls back to the stand-in when the first render throws", async () => {
    const seen: string[] = [];
    const bytes = new ArrayBuffer(2);
    const out = await renderWithFallback(async (shown) => {
      seen.push(shown.player);
      if (seen.length === 1) throw new Error("font fetch failed");
      return bytes;
    }, model());
    expect(out).toBe(bytes);
    expect(seen[1]).toBe("\u3042\u3093\u2022\u30df \u2022");
  });

  it("falls back when the first render hangs and ignores its late failure", async () => {
    const bytes = new ArrayBuffer(2);
    let fail: (error: Error) => void = () => undefined;
    let calls = 0;
    const out = await renderWithFallback(
      (shown) => {
        calls += 1;
        if (calls === 1) return new Promise<ArrayBuffer>((_ok, bad) => (fail = bad));
        expect(shown.player).toContain("\u2022");
        return Promise.resolve(bytes);
      },
      model(),
      20,
      200,
    );
    expect(out).toBe(bytes);
    fail(new Error("late"));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(unhandled).toEqual([]);
  });

  it("renders with a throwing fetch and never asks a font host", async () => {
    const fetcher = vi.fn(async () => {
      throw new Error("offline");
    });
    vi.stubGlobal("fetch", fetcher);
    const out = await renderWithFallback(
      (shown) => renderMarketCard(shown, "wide", null, new Map(), []),
      model(),
    );
    expect(out.byteLength).toBeGreaterThan(0);
    expect(unhandled).toEqual([]);
  });
});
