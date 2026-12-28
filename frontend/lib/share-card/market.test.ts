import { describe, expect, it } from "vitest";
import eng from "@/messages/eng.json";
import {
  cardPhotoUrl,
  marketCardModel,
  marketCardPath,
  marketCardText,
  readMarketCardPath,
  passportCardPath,
  readPassportCardPath,
  type MarketCardNeighbor,
  type MarketCardSource,
} from "./market";
import type { Translate } from "./model";

const t: Translate = (key, values) => {
  const text = key.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown>)[part], eng);
  return String(text).replace(/\{(\w+)\}/g, (_all, name: string) => String(values?.[name] ?? ""));
};
const number = (value: number) => String(value);

const neighbor = (name: string, icon = `https://cdn.miracleparade.com/icons/${name}.webp`): MarketCardNeighbor => ({
  id: `neighbor.${name.toLowerCase()}`,
  name: { eng: name },
  icon,
});

const PHOTO = "https://cdn.miracleparade.com/passport/user/abc123.jpg";

const listing: MarketCardSource = {
  id: "3f2c1d4e-0000-4000-8000-000000000001",
  kind: "passport",
  photo: PHOTO,
  name: "Mochi",
  server: "europe",
  starCode: "ABCD-1234",
  savedAt: "2026-12-16T10:30:00Z",
  utcOffset: 1,
  priceChangeHours: [12, 20],
  crops: [
    { id: "wheat", name: { eng: "Wheat" }, icon: "https://cdn.miracleparade.com/icons/a.webp", price: 17 },
    { id: "tomato", name: { eng: "Tomato" }, icon: null, price: 12 },
    { id: "melon", name: { eng: "Melon" }, icon: null, price: 30 },
    { id: "rice", name: { eng: "Rice" }, icon: null, price: 8 },
    { id: "corn", name: { eng: "Corn" }, icon: null, price: 9 },
  ],
  shop: [{ id: "furniture.lamp", name: { eng: "Lamp" }, price: 300 }],
};

describe("market card model", () => {
  it("puts the identity and up to four crop prices on the card", () => {
    const card = marketCardModel(listing, t, number);
    expect(card.player).toBe("Mochi");
    expect(card.starCode).toBe("ABCD-1234");
    expect(card.issued).toBe("Dec 16, 2026");
    expect(card.crops.map((crop) => [crop.name, crop.price])).toEqual([
      ["Wheat", "17"],
      ["Tomato", "12"],
      ["Melon", "30"],
      ["Rice", "8"],
    ]);
    expect(card.crops[0].icon).toBe("https://cdn.miracleparade.com/icons/full/a.png");
    expect(card.domain).toBe("miracleparade.com");
  });

  it("renders as many crops as the listing has", () => {
    expect(marketCardModel({ ...listing, crops: listing.crops.slice(0, 1) }, t, number).crops).toHaveLength(1);
    expect(marketCardModel({ ...listing, crops: [] }, t, number).crops).toEqual([]);
  });

  it("leaves the UID off unless the backend sent one", () => {
    expect(marketCardModel(listing, t, number).uid).toBeNull();
    expect(marketCardModel({ ...listing, uid: null }, t, number).uid).toBeNull();
    expect(marketCardModel({ ...listing, uid: "" }, t, number).uid).toBeNull();
    expect(marketCardModel({ ...listing, uid: "not a uid" }, t, number).uid).toBeNull();
    expect(marketCardModel({ ...listing, uid: "800712398" }, t, number).uid).toBe("800712398");
  });

  it("shows up to three friends and keeps the favorite for the photo frame", () => {
    const friends = ["Medowlyn", "Heyu", "Rebella", "Yuzu"].map((name) => neighbor(name));
    const card = marketCardModel({ ...listing, friends, favorite: friends[0] }, t, number);
    expect(card.friends.map((friend) => friend.name)).toEqual(["Medowlyn", "Heyu", "Rebella"]);
    expect(card.friends[0].icon).toBe("https://cdn.miracleparade.com/icons/full/Medowlyn.png");
    expect(card.favorite?.name).toBe("Medowlyn");
  });

  it("has no friends or favorite when the poster has none", () => {
    const card = marketCardModel(listing, t, number);
    expect(card.friends).toEqual([]);
    expect(card.favorite).toBeNull();
  });

  it("never prints placeholder hints on a real card", () => {
    const text = marketCardText(
      marketCardModel({ ...listing, friends: [], favorite: null, uid: null }, t, number),
    );
    for (const hint of ["Up to 3 neighbors", "Your character", "3D photo", "optional", "FAN GUIDES"]) {
      expect(text).not.toContain(hint);
    }
    expect(text).not.toMatch(/\d{6,}/);
  });

  it("calls an unnamed player a player", () => {
    expect(marketCardModel({ ...listing, name: "" }, t, number).player).toBe("A player");
    expect(marketCardModel({ ...listing, name: "   " }, t, number).player).toBe("A player");
  });

  it("shortens very long names and keeps other scripts whole", () => {
    expect([...marketCardModel({ ...listing, name: "N".repeat(80) }, t, number).player]).toHaveLength(24);
    expect(marketCardModel({ ...listing, name: "ほしのひかり" }, t, number).player).toBe("ほしのひかり");
  });
});

describe("passport and minimal cards", () => {
  const friends = [neighbor("Heyu"), neighbor("Rebella")];
  const full: MarketCardSource = { ...listing, uid: "800712398", friends, favorite: neighbor("Yuzu") };

  it("keeps the photo, UID and friends on a full passport", () => {
    const card = marketCardModel(full, t, number);
    expect(card.kind).toBe("passport");
    expect(card.photo).toBe(PHOTO);
    expect(card.uid).toBe("800712398");
    expect(card.friends).toHaveLength(2);
  });

  it("shows the neighbor when there is no photo", () => {
    const card = marketCardModel({ ...full, photo: "" }, t, number);
    expect(card.kind).toBe("passport");
    expect(card.photo).toBeNull();
    expect(card.favorite?.name).toBe("Yuzu");
  });

  it("falls to the minimal passport with neither photo nor neighbor", () => {
    const card = marketCardModel({ ...full, photo: null, favorite: null }, t, number);
    expect(card.kind).toBe("minimal");
    expect(card.uid).toBeNull();
    expect(card.friends).toEqual([]);
  });

  it("strips everything but the code, prices, date and typed name from a minimal card", () => {
    const card = marketCardModel({ ...full, kind: "minimal" }, t, number);
    expect(card).toMatchObject({ kind: "minimal", photo: null, uid: null, favorite: null, friends: [] });
    expect(card.typedName).toBe("Mochi");
    expect(card.starCode).toBe("ABCD-1234");
    expect(card.crops.length).toBeGreaterThan(0);
    expect(marketCardModel({ ...full, kind: "minimal", name: "  " }, t, number).typedName).toBe("");
  });

  it("decides the kind itself when an older backend sends none", () => {
    expect(marketCardModel({ ...full, kind: undefined }, t, number).kind).toBe("passport");
    expect(marketCardModel({ ...listing, kind: undefined, photo: undefined }, t, number).kind).toBe("minimal");
  });

  it("ignores photo addresses that are not plain https pictures", () => {
    for (const bad of ["http://cdn.miracleparade.com/a.jpg", "https://x.test/a.svg", "javascript:alert(1)", "https://x.test/a.jpg?x=1"]) {
      expect(cardPhotoUrl(bad)).toBeNull();
    }
    expect(cardPhotoUrl(PHOTO)).toBe(PHOTO);
  });

  it("accepts photos served from the uploads host and refuses other hosts", () => {
    const uploaded = "https://uploads.miracleparade.com/passport/user/abc123.jpg";
    expect(cardPhotoUrl(uploaded)).toBe(uploaded);
    expect(cardPhotoUrl("https://x.test/a.jpg")).toBeNull();
  });

  it("credits the partner under the prices only when they were scanned", () => {
    expect(marketCardModel(listing, t, number).note).toBe(t("marketBoard.card.note"));
    expect(marketCardModel({ ...listing, scanned: true }, t, number).note).toBe(
      t("marketBoard.planetScan.creditPlain"),
    );
  });

  it("counts the typed name and photo in the text the fonts must cover", () => {
    expect(marketCardText(marketCardModel({ ...full, name: "ほしのひかり" }, t, number))).toContain("ほしのひかり");
  });
});

describe("market card path", () => {
  it("round trips a listing id in both shapes", () => {
    const wide = marketCardPath(listing.id);
    const tall = marketCardPath(listing.id, "tall");
    expect(wide).toBe(`/og/market/${listing.id}.png`);
    expect(tall).toBe(`/og/market/${listing.id}-tall.png`);
    expect(readMarketCardPath(wide.slice(4).split("/"))).toEqual({ id: listing.id, format: "wide" });
    expect(readMarketCardPath(tall.slice(4).split("/"))).toEqual({ id: listing.id, format: "tall" });
  });

  it("refuses bad ids and other shapes", () => {
    expect(readMarketCardPath(["market", "nope.png"])).toBeNull();
    expect(readMarketCardPath(["market", "nope-tall.png"])).toBeNull();
    expect(readMarketCardPath(["market", `${listing.id}`])).toBeNull();
    expect(readMarketCardPath(["market", `${listing.id}-wide.png`])).toBeNull();
    expect(readMarketCardPath(["market"])).toBeNull();
    expect(readMarketCardPath(["eng", `${listing.id}.png`])).toBeNull();
  });
});

describe("passport card path", () => {
  const token = "Zk3-9_aBcdEfGhIjKlMnOp";

  it("round trips an opaque token in both shapes", () => {
    expect(passportCardPath(token)).toBe(`/og/passport/${token}.png`);
    expect(passportCardPath(token, "tall")).toBe(`/og/passport/${token}-tall.png`);
    expect(readPassportCardPath(["passport", `${token}.png`])).toEqual({ token, format: "wide" });
    expect(readPassportCardPath(["passport", `${token}-tall.png`])).toEqual({ token, format: "tall" });
  });

  it("refuses short tokens, numbers and other prefixes", () => {
    expect(readPassportCardPath(["passport", "short.png"])).toBeNull();
    expect(readPassportCardPath(["passport", "12345.png"])).toBeNull();
    expect(readPassportCardPath(["passport", token])).toBeNull();
    expect(readPassportCardPath(["market", `${token}.png`])).toBeNull();
    expect(readPassportCardPath(["passport", `${token}!.png`])).toBeNull();
  });
});

describe("passport card wording", () => {
  it("has no fan-made disclaimer line and keeps the domain", () => {
    expect(JSON.stringify(eng.marketBoard.card)).not.toContain("HoYoverse");
    expect(Object.keys(eng.marketBoard.card)).not.toContain("disclaimer");
    expect(eng.marketBoard.card.domain).toBe("miracleparade.com");
  });
});
