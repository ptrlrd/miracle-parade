import { describe, expect, it, vi } from "vitest";
import type { OwnMarketListing } from "@/lib/editor-api";
import { failedScan, type PlanetScanRun, type PlanetScanState } from "@/lib/planet-scan";

vi.mock("@/app/components/tools/market-store", () => ({ sharedDeviceKey: async () => "" }));

import { marketAfterLoad, type HeldMarket } from "./use-planet-scan";

const CODE = "USA-1234ABCD";
const failed = failedScan(CODE, "full", Date.now() + 60_000);
const waiting: PlanetScanRun = { ...failed, state: "waiting", reason: null, retryAt: null, position: 2 };
const planet = (scan: PlanetScanRun | null): PlanetScanState => ({ available: true, keepDays: 7, scan, keep: null });
const held = (scan: PlanetScanRun | null): HeldMarket => ({ key: "|", listing: null, planetScan: planet(scan) });
const listing = { starCode: CODE } as OwnMarketListing;
const now = { key: "|new-key", sameVisitor: true };

describe("the listing that is loaded again for a new device key", () => {
  it("keeps the line, the failure and the listing that a scan answered with meanwhile", () => {
    const late = { listing: null, planetScan: planet(null) };
    for (const scan of [waiting, failed]) {
      expect(marketAfterLoad(held(scan), late, { ...now, answered: true })).toEqual({ ...held(scan), key: "|new-key" });
    }
    const done = { ...held({ ...waiting, state: "done" as const }), listing };
    expect(marketAfterLoad(done, late, { ...now, answered: true }).listing).toBe(listing);
  });

  it("takes what was loaded when no scan answered in between", () => {
    const loaded = { listing, planetScan: planet(waiting) };
    expect(marketAfterLoad(held(null), loaded, { ...now, answered: false })).toEqual({ key: "|new-key", ...loaded });
    expect(marketAfterLoad(null, loaded, { ...now, sameVisitor: false, answered: false })).toEqual({ key: "|new-key", ...loaded });
  });

  it("keeps the form usable when only the second load fails", () => {
    expect(marketAfterLoad(held(null), null, { ...now, answered: false }).planetScan?.available).toBe(true);
    expect(marketAfterLoad(null, null, { ...now, sameVisitor: false, answered: false })).toEqual({
      key: "|new-key",
      listing: null,
      planetScan: null,
    });
  });

  it("never carries anything over to another visitor", () => {
    const loaded = { listing: null, planetScan: planet(null) };
    expect(marketAfterLoad(held(waiting), loaded, { key: "someone|", sameVisitor: false, answered: true })).toEqual({
      key: "someone|",
      ...loaded,
    });
  });
});
