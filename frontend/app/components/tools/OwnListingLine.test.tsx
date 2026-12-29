import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Locale } from "@/i18n/locales";
import { englishFallback, messagesFor, ownMessages, hasOwnValue, type Messages } from "@/i18n/messages";
import eng from "@/messages/eng.json";
import type { OwnMarketListing } from "@/lib/editor-api";
import { TIMED_WORDS } from "@/lib/planet-scan";
import { StarCodeRow, type PlanetOffer } from "./MarketParts";
import { OwnListingLine } from "./OwnListingLine";
import { ScanWords } from "./scan-words";

vi.mock("@/i18n/navigation", () => ({ Link: "a" }));

const NOW = Date.parse("2026-12-28T05:12:00Z");
const scan = {
  by: "Glenn's Goods",
  url: "https://glennsgoods.com",
  scannedAt: "2026-12-28T05:00:00Z",
  cropsUntil: "2026-12-28T07:01:00Z",
  stockCount: null,
  stockUntil: "2026-12-28T11:00:00Z",
};
const scanned = {
  id: "one",
  starCode: "USA-1234ABCD",
  server: "america",
  name: "",
  crops: [],
  shop: [],
  shopPrices: {},
  savedAt: "2026-12-28T05:00:00Z",
  source: "scanned",
  scan,
  cropsExpired: false,
  shopExpired: false,
  hidden: false,
} as unknown as OwnMarketListing;
const typed = { ...scanned, source: "player", scan: null } as unknown as OwnMarketListing;

const catalogOf = (locale: Locale) => Promise.all([messagesFor(locale), ownMessages(locale)]);
const UNTRANSLATED: Awaited<ReturnType<typeof catalogOf>> = [englishFallback(eng) as Messages, {}];

async function render(locale: Locale, node: ReactNode, catalog?: typeof UNTRANSLATED): Promise<string> {
  const [messages, own] = catalog ?? (await catalogOf(locale));
  const translated = TIMED_WORDS.filter((word) => locale === "eng" || hasOwnValue(own, `marketBoard.${word}`));
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC">
      <ScanWords translated={translated}>{node}</ScanWords>
    </NextIntlClientProvider>,
  ).replace(/<[^>]+>/g, "");
}

function line(locale: Locale, listing: OwnMarketListing, catalog?: typeof UNTRANSLATED): Promise<string> {
  return render(locale, <OwnListingLine listing={listing} keep={null} now={NOW} onScanAgain={null} />, catalog);
}

function row(locale: Locale, listing: OwnMarketListing, catalog?: typeof UNTRANSLATED): Promise<string> {
  const offer = { ...listing, listingId: "one", price: 20 } as unknown as PlanetOffer;
  return render(
    locale,
    <StarCodeRow offer={offer} price="20" now={NOW} mine={false} admin={false} onRemove={() => undefined} />,
    catalog,
  );
}

describe("the time on a scanned listing", () => {
  it("is the end of its own prices", async () => {
    const clock = /Scanned 12 minutes ago · Prices until \d{1,2}:01\s[AP]M/;
    expect(await line("eng", scanned)).toMatch(clock);
    expect(await row("eng", scanned)).toMatch(clock);
  });

  it("does not say that the market prices changed once its own prices ended", async () => {
    const text = await line("eng", { ...scanned, cropsExpired: true });
    expect(text).toMatch(/Scanned 12 minutes ago/);
    expect(text).toMatch(/The scanned prices ended at \d{1,2}:01\s[AP]M\./);
    expect(text).not.toContain("have changed since you posted");
    expect(await line("eng", { ...typed, cropsExpired: true })).toContain("have changed since you posted");
  });
});

describe("a language without these sentences yet", () => {
  it("shows a scanned listing in one language", async () => {
    for (const text of [await line("deu", scanned, UNTRANSLATED), await row("deu", scanned, UNTRANSLATED)]) {
      expect(text).toMatch(/Scanned 12 minutes ago · Prices until \d{1,2}:01\s[AP]M/);
      expect(text).not.toContain("vor 12 Minuten");
    }
  });

  it("shows only the age on what a player typed", async () => {
    for (const text of [await line("deu", typed, UNTRANSLATED), await row("deu", typed, UNTRANSLATED)]) {
      expect(text).toContain("vor 12 Minuten");
      expect(text).not.toContain("Player reported");
    }
  });

  it("says all of it in that language once it is translated", async () => {
    for (const text of [await line("deu", scanned), await row("deu", scanned)]) {
      expect(text).toContain("vor 12 Minuten");
      expect(text).not.toMatch(/Scanned|ago|Prices/);
    }
  });

  it("names the source in English", async () => {
    expect(await line("eng", typed)).toContain("Player reported 12 minutes ago");
    expect(await row("eng", typed)).toContain("Player reported 12 minutes ago");
  });
});

describe("a planet from the partner's list", () => {
  const read = {
    listingId: null,
    starCode: "USA-9999ZZZZ",
    name: "",
    savedAt: "2026-12-28T05:00:00Z",
    source: "partner",
    until: "2026-12-28T07:01:00Z",
    scan: { ...scan, scannedAt: null, stockCount: 50 },
    price: 20,
  } as PlanetOffer;
  const shown = (offer: PlanetOffer, admin = false) =>
    render(
      "eng",
      <StarCodeRow offer={offer} price="20" now={NOW} mine={false} admin={admin} onRemove={() => undefined} />,
    );

  it("names who scanned it and when its prices end, without a scan time", async () => {
    const text = await shown(read);
    expect(text).toMatch(/Goods · Prices until \d{1,2}:01\s[AP]M · 50 items in the shop/);
    expect(text).not.toMatch(/ago|Invalid/);
  });

  it("says when the stock changes on a seller", async () => {
    const seller = { ...read, scan: { ...read.scan!, cropsUntil: null, stockCount: null } };
    expect(await shown(seller)).toMatch(/Goods · Stock changes at \d{1,2}:01\s[AP]M/);
  });

  it("offers no report or removal, because no player posted it", async () => {
    const posted = await shown({ ...read, listingId: "one", source: "scanned" }, true);
    const partner = await shown(read, true);
    expect(posted).toContain("Remove");
    expect(posted).toContain("Report");
    expect(partner).not.toContain("Remove");
    expect(partner).not.toContain("Report");
  });
});
