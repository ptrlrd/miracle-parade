import { describe, expect, it } from "vitest";
import { UNKNOWN, accountImportPlan, known, visitorImportPlan } from "./import-snapshot";

const imports = { importsFriends: true, importsPrices: true };

describe("accountImportPlan", () => {
  it("saves and can undo both parts when both previous values are known", () => {
    expect(accountImportPlan({ friends: known(["a"]), prices: known([]), ...imports })).toEqual({
      commitFriends: true,
      keepFriendsStaged: false,
      commitPrices: true,
      keepPricesStaged: false,
    });
  });

  it("keeps friends staged and never saves them while the saved friends are still loading", () => {
    expect(accountImportPlan({ friends: UNKNOWN, prices: known([]), ...imports })).toEqual({
      commitFriends: false,
      keepFriendsStaged: true,
      commitPrices: true,
      keepPricesStaged: false,
    });
  });

  it("keeps prices staged and never saves them when the prices request failed", () => {
    expect(accountImportPlan({ friends: known([]), prices: UNKNOWN, ...imports })).toEqual({
      commitFriends: true,
      keepFriendsStaged: false,
      commitPrices: false,
      keepPricesStaged: true,
    });
  });

  it("does nothing for a part the import does not carry", () => {
    expect(
      accountImportPlan({
        friends: UNKNOWN,
        prices: UNKNOWN,
        importsFriends: false,
        importsPrices: false,
      }),
    ).toEqual({
      commitFriends: false,
      keepFriendsStaged: false,
      commitPrices: false,
      keepPricesStaged: false,
    });
  });
});

describe("visitorImportPlan", () => {
  it("saves when the previous passport is known, including when there was none", () => {
    expect(visitorImportPlan(known(null))).toEqual({ commit: true });
    expect(visitorImportPlan(known({ player: "x" }))).toEqual({ commit: true });
  });

  it("does not save when the previous passport request failed", () => {
    expect(visitorImportPlan(UNKNOWN)).toEqual({ commit: false });
  });
});
