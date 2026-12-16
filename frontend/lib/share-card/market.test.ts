import { describe, expect, it } from "vitest";
import eng from "@/messages/eng.json";
import {
  marketCardModel,
  marketCardPath,
  readMarketCardPath,
  type MarketCardSource,
} from "./market";
import type { Translate } from "./model";

const t: Translate = (key, values) => {
  const text = key.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown>)[part], eng);
  return String(text).replace(/\{(\w+)\}/g, (_all, name: string) => String(values?.[name] ?? ""));
};
const number = (value: number) => String(value);
const serverName = (server: string) => ({ europe: "Europe" })[server as "europe"] ?? server;

const listing: MarketCardSource = {
  id: "3f2c1d4e-0000-4000-8000-000000000001",
  name: "Mochi",
  server: "europe",
  starCode: "ABCD-1234",
  savedAt: "2026-12-16T10:30:00Z",
  utcOffset: 1,
  priceChangeHours: [12, 20],
  crops: [
    { id: "wheat", name: { eng: "Wheat" }, icon: "https://cdn.miracleparade.com/a.png", price: 17 },
    { id: "tomato", name: { eng: "Tomato" }, icon: null, price: 12 },
  ],
  shop: Array.from({ length: 8 }, (_, at) => ({
    id: `furniture.item-${at}`,
    name: { eng: `Item ${at}` },
    price: at % 2 ? 300 : null,
  })),
};

describe("market card model", () => {
  it("puts the identity, prices and goods on the card", () => {
    const card = marketCardModel(listing, t, serverName, number);
    expect(card.player).toBe("Mochi");
    expect(card.server).toBe("Europe");
    expect(card.starCode).toBe("ABCD-1234");
    expect(card.crops.map((crop) => [crop.name, crop.price])).toEqual([
      ["Wheat", "17"],
      ["Tomato", "12"],
    ]);
    expect(card.crops[0].icon).toBe("https://cdn.miracleparade.com/a.png");
    expect(card.goods).toHaveLength(6);
    expect(card.goods[1]).toEqual({ name: "Item 1", price: "300" });
    expect(card.goods[0].price).toBeNull();
    expect(card.issued).toBe("Issued Dec 16, 2026");
    expect(card.changes).toBe("Prices change at 12:00 / 20:00 server time");
    expect(card.domain).toBe("miracleparade.com/market");
  });

  it("calls an unnamed player a player and copes without shop items", () => {
    const card = marketCardModel({ ...listing, name: "", shop: [] }, t, serverName, number);
    expect(card.player).toBe("A player");
    expect(card.goods).toEqual([]);
  });

  it("shortens very long names", () => {
    const card = marketCardModel({ ...listing, name: "N".repeat(80) }, t, serverName, number);
    expect([...card.player]).toHaveLength(28);
  });
});

describe("market card path", () => {
  it("round trips a listing id", () => {
    const path = marketCardPath(listing.id);
    expect(path).toBe(`/og/market/${listing.id}.png`);
    expect(readMarketCardPath(path.slice(4).split("/"))).toBe(listing.id);
  });

  it("refuses bad ids and other shapes", () => {
    expect(readMarketCardPath(["market", "nope.png"])).toBeNull();
    expect(readMarketCardPath(["market", `${listing.id}`])).toBeNull();
    expect(readMarketCardPath(["market"])).toBeNull();
    expect(readMarketCardPath(["eng", `${listing.id}.png`])).toBeNull();
  });
});
