import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { OwnMarketListing } from "@/lib/editor-api";
import { EMPTY_CATALOG, EMPTY_DRAFT } from "@/lib/market-board";
import { failedScan, type PlanetScanRun, type PlanetScanState } from "@/lib/planet-scan";
import messages from "@/messages/eng.json";
import { MarketListSheet } from "./MarketListSheet";
import type { PlanetScanControls } from "./use-planet-scan";

vi.mock("@/i18n/navigation", () => ({ Link: "a" }));
vi.mock("@/app/components/ui/UidImport", () => ({
  useImportStatus: () => "off",
  useImportRunner: () => ({ phase: { kind: "idle" }, run: () => undefined, cancel: () => undefined }),
  ImportNotice: () => null,
}));

const CODE = "USA-1234ABCD";
const waiting: PlanetScanRun = {
  ...failedScan(CODE, "down", Date.now()),
  state: "waiting",
  reason: null,
  retryAt: null,
  position: 3,
  waitSeconds: 36,
};
const listing = {
  id: "one",
  starCode: CODE,
  server: "america",
  name: "",
  crops: [{ id: "pineapple", price: 4 }],
  shop: [],
  shopPrices: {},
  source: "scanned",
  scan: {
    by: "Glenn's Goods",
    url: "https://glennsgoods.com",
    scannedAt: "2026-12-28T05:00:00Z",
    cropsUntil: "2026-12-28T07:01:00Z",
    stockCount: 51,
    stockUntil: "2026-12-28T11:00:00Z",
  },
} as unknown as OwnMarketListing;

function sheet(
  state: Partial<PlanetScanState> | null,
  own: OwnMarketListing | null = null,
  changes: Partial<PlanetScanControls> = {},
): string {
  const nothing = async () => undefined;
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="eng" messages={messages} timeZone="UTC">
      <MarketListSheet
        catalog={EMPTY_CATALOG}
        initial={{ ...EMPTY_DRAFT, starCode: CODE, server: "america" }}
        listing={own}
        scanning={{
          state: state && { available: true, keepDays: 7, scan: null, keep: null, ...state },
          starting: false,
          offline: false,
          stopped: false,
          overwrites: null,
          confirmOverwrite: nothing,
          cancelOverwrite: () => undefined,
          start: nothing,
          stop: nothing,
          putAway: () => undefined,
          setKeep: async () => true,
          ...changes,
        }}
        signedOut
        savedServer="america"
        money={(amount) => `${amount} Dough`}
        ready
        updating={own !== null}
        recent={[]}
        now={null}
        onSubmit={async () => null}
        onRemove={null}
        removing={false}
        share={null}
        onClose={() => undefined}
      />
    </NextIntlClientProvider>,
  );
}

const CREDIT =
  /Our partner <a href="https:\/\/glennsgoods\.com" target="_blank" rel="noopener" class="link[^"]* max-sm:py-3\.5">Glenn&#x27;s Goods<\/a> does the scanning<\/p>/;

describe("the sheet that lists a planet", () => {
  it("offers the scan first, with the credit and the other ways", () => {
    const html = sheet({});
    expect(html).toContain("Scan my planet");
    expect(html).toMatch(CREDIT);
    expect(html).toContain("Your planet is scanned again after every price change, for 7 days.");
    expect(html).toContain("List from a picture");
    expect(html).toContain("Enter prices by hand");
  });

  it("opens as it did before when scanning is not available", () => {
    const html = sheet({ available: false });
    expect(html).not.toContain("Scan my planet");
    expect(html).not.toContain("does the scanning");
    expect(html).toContain("Drop a picture here");
  });

  it("shows the place in line and that the page can be closed", () => {
    const html = sheet({ scan: waiting });
    expect(html).toContain("Waiting in line");
    expect(html).toContain("Place in line: 3 · About 40 seconds");
    expect(html).toContain("You can close this.");
    expect(html).toContain("Stop the scan");
  });

  it("shows prices as they were read, the stock and the credit when it is done", () => {
    const html = sheet({ scan: { ...waiting, state: "done" } }, listing);
    expect(html).toContain("Your planet is listed");
    expect(html).toContain("4 Dough");
    expect(html).toContain("51 items in your shop");
    expect(html).toContain("Add the items you sell");
    expect(html).toMatch(CREDIT);
  });

  it("explains a failure and leaves the other ways open", () => {
    const html = sheet({ scan: failedScan(CODE, "closed", Date.now() + 540_000) });
    expect(html).toContain("This planet can&#x27;t be scanned right now.");
    expect(html).toContain("Enter prices by hand");
  });

  it("offers no second try on the same day after the daily limit", () => {
    const html = sheet({ scan: failedScan(CODE, "daily", Date.now()) });
    expect(html).toContain(`${CODE} has been scanned as often as it can be today.`);
    expect(html).not.toContain('type="submit"');
  });

  it("keeps the failure on screen when scanning became unavailable", () => {
    const html = sheet({ available: false, scan: failedScan(CODE, "unavailable", Date.now() + 600_000) });
    expect(html).toContain("Scanning is unavailable right now.");
    expect(html).toContain("Enter prices by hand");
    expect(html).not.toContain('type="submit"');
  });

  it("puts a failure and a stop in an element that can take the focus", () => {
    const failed = sheet({ scan: failedScan(CODE, "down", Date.now()) });
    expect(failed).toMatch(/<div tabindex="-1"[^>]*><p role="alert"/);
    expect(sheet({}, null, { stopped: true })).toMatch(/<div tabindex="-1"[^>]*><p role="status"/);
  });

  it("asks before a second listing on this browser is removed", () => {
    const html = sheet({}, listing, { overwrites: "EUR-ZZZZ9999" });
    expect(html).toContain("This browser also lists EUR-ZZZZ9999 without an account. Scanning now removes that listing.");
    expect(html).toContain("Remove it and scan");
    expect(html).toContain("Keep both");
    expect(html).not.toContain('type="submit"');
  });

  it("locks the Star Code field while the question is open", () => {
    const field = (html: string) => html.match(/<input type="text"[^>]*>/)?.[0] ?? "";
    expect(field(sheet({}, listing, { overwrites: "EUR-ZZZZ9999" }))).toContain('disabled=""');
    expect(field(sheet({}, listing))).not.toContain('disabled=""');
  });

  it("asks only one question about a listing that goes away", () => {
    const other = { ...listing, starCode: "USA-9999ZZZZ" };
    expect(sheet({}, other)).toContain("You have USA-9999ZZZZ listed now. Scanning this planet replaces it.");
    expect(sheet({}, other, { overwrites: "EUR-ZZZZ9999" })).not.toContain("replaces it");
  });

  it("shows no example inside the Star Code field", () => {
    expect(sheet({})).toContain('placeholder=""');
  });
});
