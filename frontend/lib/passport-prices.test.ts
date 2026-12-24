import { describe, expect, it } from "vitest";
import type { OwnMarketListing } from "./editor-api";
import {
  checkPriceRows,
  listingWithPrices,
  marketNote,
  passportPreview,
  pricesBody,
  pricesToRestore,
  pricesFromPreview,
  rowsFromCrops,
  NO_PRICES,
} from "./passport-prices";
import { foundFields, importOutcome, type UidPreview } from "./uid-import";
import type { MarketCrop } from "./market-board";

const CROPS: MarketCrop[] = [
  { id: "wheat", name: "Wheat", min: 6, max: 24 },
  { id: "tomato", name: "Tomato", min: 12, max: 48 },
];

function preview(market: Partial<UidPreview["market"]> = {}, dropped = 0): UidPreview {
  return {
    uid: "100200300",
    server: "asia",
    name: "Pip",
    planet: "",
    neighbors: [],
    look: { pieces: [] },
    market: { open: true, crops: [], shop: [], ...market },
    dropped: { pieces: 0, neighbors: 0, crops: dropped, shop: 0 },
  };
}

describe("pricesFromPreview", () => {
  it("keeps only crops the catalog knows and whose price fits, and counts the rest as left", () => {
    const found = pricesFromPreview(
      preview({
        crops: [
          { id: "wheat", price: 17 },
          { id: "tomato", price: 4000 },
          { id: "ghost", price: 10 },
        ],
      }, 1),
      CROPS,
    );
    expect(found.rows).toEqual([{ id: "wheat", price: "17" }]);
    expect(found.left).toBe(3);
  });

  it("finds nothing without a catalog", () => {
    const found = pricesFromPreview(preview({ crops: [{ id: "wheat", price: 17 }] }), []);
    expect(found.rows).toEqual([]);
    expect(found.left).toBe(1);
  });
});

describe("the import message for the passport", () => {
  it("lists market prices as found when a price was kept", () => {
    const source = preview({ crops: [{ id: "wheat", price: 17 }], shop: [{ id: "shop.x", price: 5 }] });
    const shown = passportPreview(source, [{ id: "wheat", price: "17" }]);
    expect(shown.market.shop).toEqual([]);
    const outcome = importOutcome(shown, ["name", "prices"], { left: 0 });
    expect(outcome.filled).toEqual(["name", "prices"]);
    expect(outcome.missing).toEqual([]);
  });

  it("does not count Glenn's Goods as market prices", () => {
    const source = preview({ shop: [{ id: "shop.x", price: 5 }] });
    expect(foundFields(source)).toContain("prices");
    const shown = passportPreview(source, []);
    expect(foundFields(shown)).not.toContain("prices");
    expect(importOutcome(shown, ["name", "prices"], { left: 0 }).missing).toEqual(["prices"]);
  });

  it("does not report prices that did not fit as filled", () => {
    const source = preview({ crops: [{ id: "tomato", price: 4000 }] });
    const shown = passportPreview(source, []);
    expect(importOutcome(shown, ["prices"], { left: 1 }).missing).toEqual(["prices"]);
  });

  it("says plainly why there are no prices", () => {
    expect(marketNote(preview({ open: false }))).toBe("closed");
    expect(marketNote(preview({ open: true }))).toBe("empty");
    expect(marketNote(preview({ crops: [{ id: "wheat", price: 17 }] }))).toBeNull();
  });
});

describe("checkPriceRows", () => {
  it("accepts prices inside each crop's limits", () => {
    expect(checkPriceRows(rowsFromCrops([{ id: "wheat", price: 24 }]), CROPS)).toEqual({
      ok: true,
      crops: [{ id: "wheat", price: 24 }],
    });
  });

  it("names the first crop that is out of range, blank, fractional or unknown", () => {
    for (const price of ["5", "25", "", "1.5", "-3", "abc"]) {
      expect(checkPriceRows([{ id: "wheat", price }], CROPS)).toEqual({ ok: false, id: "wheat" });
    }
    expect(checkPriceRows([{ id: "ghost", price: "10" }], CROPS)).toEqual({ ok: false, id: "ghost" });
  });
});

describe("pricesBody", () => {
  it("sends nothing when the prices were not touched", () => {
    expect(pricesBody(NO_PRICES, [], "asia", null)).toBeUndefined();
    expect(pricesBody({ rows: [], dirty: false }, [{ id: "wheat", price: 9 }], "asia", null)).toBeUndefined();
  });

  it("sends the chosen server with the prices", () => {
    expect(pricesBody({ rows: [], dirty: true }, [{ id: "wheat", price: 9 }], "europe", null)).toEqual({
      server: "europe",
      crops: [{ id: "wheat", price: 9 }],
    });
  });

  it("clears with the stored server when none is chosen, and never invents one for prices", () => {
    expect(pricesBody({ rows: [], dirty: true }, [], "", "asia")).toEqual({ server: "asia", crops: [] });
    expect(pricesBody({ rows: [], dirty: true }, [{ id: "wheat", price: 9 }], "", "asia")).toBeUndefined();
  });
});

describe("putting prices back after Undo", () => {
  const europe = { server: "europe", crops: [{ id: "wheat", price: 9 }] };
  const america = { server: "america", crops: [{ id: "tomato", price: 20 }] };

  it("restores them to the server they were saved for", () => {
    expect(pricesToRestore(europe, america)).toEqual(europe);
    expect(pricesToRestore(europe, { ...europe, server: "america" })).toEqual(europe);
  });

  it("removes the imported prices when there were none before", () => {
    expect(pricesToRestore({ server: null, crops: [] }, america)).toEqual({ server: "america", crops: [] });
  });

  it("sends nothing when the server still has the earlier prices", () => {
    expect(pricesToRestore(europe, structuredClone(europe))).toBeNull();
    expect(pricesToRestore({ server: null, crops: [] }, { server: null, crops: [] })).toBeNull();
  });
});

describe("listingWithPrices", () => {
  const identity = { starCode: "ASIA-ABCD1234", server: "asia" as const, name: "Pip" };
  const own = {
    id: "1",
    starCode: "ASIA-ABCD1234",
    server: "asia",
    name: "Pip",
    crops: [
      { id: "wheat", price: 8 },
      { id: "tomato", price: 20 },
    ],
    shop: ["furniture.lamp"],
    shopPrices: { "furniture.lamp": 99 },
    cropsExpired: false,
    shopExpired: false,
  } as unknown as OwnMarketListing;

  it("starts a fresh listing with only the imported prices and no goods", () => {
    expect(listingWithPrices(null, identity, [{ id: "wheat", price: 17 }])).toEqual({
      ...identity,
      crops: [{ id: "wheat", price: 17 }],
      shop: [],
    });
  });

  it("updates an existing listing without dropping its other crops or goods", () => {
    const merged = listingWithPrices(own, identity, [{ id: "wheat", price: 17 }]);
    expect(merged.crops).toEqual([
      { id: "wheat", price: 17 },
      { id: "tomato", price: 20 },
    ]);
    expect(merged.shop).toEqual([{ id: "furniture.lamp", price: 99 }]);
  });

  it("does not carry an old listing from another server", () => {
    const merged = listingWithPrices({ ...own, server: "europe" }, identity, [{ id: "wheat", price: 17 }]);
    expect(merged.crops).toEqual([{ id: "wheat", price: 17 }]);
    expect(merged.shop).toEqual([]);
  });
});

describe("pricesFromPreview order", () => {
  it("puts the prices highest in their own range first and keeps ties in order", () => {
    const wide: MarketCrop[] = [
      { id: "a", name: "A", min: 10, max: 20 },
      { id: "b", name: "B", min: 100, max: 200 },
      { id: "c", name: "C", min: 1, max: 100 },
      { id: "d", name: "D", min: 10, max: 20 },
    ];
    const found = pricesFromPreview(
      preview({
        crops: [
          { id: "a", price: 12 },
          { id: "b", price: 190 },
          { id: "c", price: 20 },
          { id: "d", price: 12 },
        ],
      }),
      wide,
    );
    expect(found.rows.map((row) => row.id)).toEqual(["b", "a", "d", "c"]);
  });
});

import { planListing } from "./passport-prices";
import { checkPlayerDraft } from "./player-profile";

describe("planListing", () => {
  const crops = [{ id: "wheat", price: 9 }];
  it("does nothing when the box is not ticked", () => {
    expect(planListing(false, crops, "asia", "ASIA-ABCD1234", "Pip")).toEqual({ kind: "none" });
  });

  it("lists the prices shown when ticked, even if no price was edited", () => {
    expect(planListing(true, crops, "asia", "ASIA-ABCD1234", "Pip")).toEqual({
      kind: "list",
      server: "asia",
      starCode: "ASIA-ABCD1234",
      name: "Pip",
      crops,
    });
  });

  it("says it cannot list without a server, a Star Code or prices", () => {
    expect(planListing(true, crops, null, "ASIA-ABCD1234", "Pip")).toEqual({ kind: "blocked" });
    expect(planListing(true, crops, "asia", "  ", "Pip")).toEqual({ kind: "blocked" });
    expect(planListing(true, [], "asia", "ASIA-ABCD1234", "Pip")).toEqual({ kind: "blocked" });
  });
});

describe("a Star Code typed without its prefix", () => {
  const draft = { name: "Pip", uid: "", server: "asia", starCode: "abcd1234", neighbor: "" };
  it("gets the prefix of the chosen server", () => {
    const checked = checkPlayerDraft(draft);
    expect(checked.ok && checked.player.starCode).toBe("ASIA-ABCD1234");
  });

  it("stays an error when no server is chosen", () => {
    expect(checkPlayerDraft({ ...draft, server: "" })).toEqual({ ok: false, field: "starCode" });
  });

  it("stays an error when the rest is not a valid tail", () => {
    expect(checkPlayerDraft({ ...draft, starCode: "ab" })).toEqual({ ok: false, field: "starCode" });
  });

  it("keeps a full code as it is", () => {
    const checked = checkPlayerDraft({ ...draft, server: "europe", starCode: "EUR-ABCD1234" });
    expect(checked.ok && checked.player.starCode).toBe("EUR-ABCD1234");
  });
});
