import { describe, expect, it } from "vitest";
import {
  EMPTY_PLAYER,
  checkPlayerDraft,
  mergePlayer,
  playerIsEmpty,
  readPlayerProfile,
  samePlayer,
} from "./player-profile";

describe("player profile", () => {
  it("reads a stored profile and drops what is not valid", () => {
    expect(readPlayerProfile(null)).toEqual(EMPTY_PLAYER);
    expect(readPlayerProfile("x")).toEqual(EMPTY_PLAYER);
    expect(
      readPlayerProfile({ name: "  Mochi   Star ", uid: "123456789", server: "asia", starCode: "asia-abcd1234" }),
    ).toEqual({ name: "Mochi Star", uid: "123456789", server: "asia", starCode: "ASIA-ABCD1234", neighbor: "" });
    expect(readPlayerProfile({ name: 5, uid: "12ab", server: "moon", starCode: "!" })).toEqual(EMPTY_PLAYER);
    expect(readPlayerProfile({ name: "x".repeat(40) }).name).toHaveLength(24);
  });

  it("checks a draft before it is saved", () => {
    const blank = { name: "", uid: "", server: "", starCode: "", neighbor: "" };
    expect(checkPlayerDraft(blank)).toEqual({ ok: true, player: EMPTY_PLAYER });
    expect(checkPlayerDraft({ ...blank, uid: "12345" })).toEqual({ ok: false, field: "uid" });
    expect(checkPlayerDraft({ ...blank, uid: "1234567890123" })).toEqual({ ok: false, field: "uid" });
    expect(checkPlayerDraft({ ...blank, uid: "12 3456" })).toEqual({ ok: false, field: "uid" });
    expect(checkPlayerDraft({ ...blank, starCode: "a!" })).toEqual({ ok: false, field: "starCode" });
    expect(
      checkPlayerDraft({
        name: " Kiki ",
        uid: " 600123456 ",
        server: "asia",
        starCode: "asia-qaqd6fyb",
        neighbor: "neighbor.mochi",
      }),
    ).toEqual({
      ok: true,
      player: {
        name: "Kiki",
        uid: "600123456",
        server: "asia",
        starCode: "ASIA-QAQD6FYB",
        neighbor: "neighbor.mochi",
      },
    });
    expect(checkPlayerDraft({ ...blank, server: "moon" })).toEqual({ ok: true, player: EMPTY_PLAYER });
  });

  it("keeps a favorite neighbor only when it is a neighbor id", () => {
    expect(readPlayerProfile({ neighbor: "neighbor.123" }).neighbor).toBe("neighbor.123");
    expect(readPlayerProfile({ neighbor: "critter.koi" }).neighbor).toBe("");
    expect(readPlayerProfile({ neighbor: 7 }).neighbor).toBe("");
    expect(readPlayerProfile({ name: "Kiki" }).neighbor).toBe("");
    expect(playerIsEmpty({ ...EMPTY_PLAYER, neighbor: "neighbor.123" })).toBe(false);
    expect(samePlayer(EMPTY_PLAYER, { ...EMPTY_PLAYER, neighbor: "neighbor.123" })).toBe(false);
  });

  it("knows empty and equal profiles", () => {
    expect(playerIsEmpty(EMPTY_PLAYER)).toBe(true);
    expect(playerIsEmpty({ ...EMPTY_PLAYER, server: "tw" })).toBe(false);
    expect(samePlayer(EMPTY_PLAYER, { ...EMPTY_PLAYER })).toBe(true);
    expect(samePlayer(EMPTY_PLAYER, { ...EMPTY_PLAYER, uid: "123456" })).toBe(false);
  });

  it("fills gaps on this device from the account", () => {
    expect(
      mergePlayer(
        { name: "Kiki", uid: "", server: "", starCode: "EUR-MINE0001", neighbor: "" },
        { name: "Old", uid: "123456", server: "asia", starCode: "ASIA-ACCT0001", neighbor: "neighbor.12" },
      ),
    ).toEqual({ name: "Kiki", uid: "123456", server: "asia", starCode: "EUR-MINE0001", neighbor: "neighbor.12" });
  });
});
