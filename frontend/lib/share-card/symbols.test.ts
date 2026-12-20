import { describe, expect, it, vi } from "vitest";
import { withinDeadline, withoutSymbols } from "./symbols";
import { marketCardModel, type MarketCardSource } from "./market";
import { renderMarketCard } from "./market-render";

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

describe("a card for a name with symbols and emoji", () => {
  it("never asks the network for a font and still renders", async () => {
    const fetcher = vi.fn(async () => {
      throw new Error("offline");
    });
    vi.stubGlobal("fetch", fetcher);
    const source: MarketCardSource = {
      id: "x",
      name: "Star\u2606 \u{1f338}\u{1f469}\u200d\u{1f33e}",
      server: "america",
      starCode: "USA-1234567908",
      savedAt: "2026-12-01T00:00:00Z",
      expiresAt: "2026-12-02T00:00:00Z",
      utcOffset: -8,
      crops: [],
      shop: [],
    } as unknown as MarketCardSource;
    const model = marketCardModel(source, (key: string) => key, (value: number) => String(value));
    expect(model.player).toBe("Star\u2022 \u2022");
    await renderMarketCard(model, "wide", null, new Map(), []);
    const outside = (fetcher.mock.calls as unknown[][]).map((call) => String(call[0])).filter((url) => !url.startsWith("data:"));
    expect(outside).toEqual([]);
    vi.unstubAllGlobals();
  });
});
