import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { readManifest, resolveOutfit, type CharacterManifest, type Look } from "./character";
import {
  cleanUid,
  foundFields,
  friendsFromPreview,
  importOutcome,
  importProblem,
  importWait,
  lookFromPreview,
  marketFromPreview,
  planetFromPreview,
  savedLookFromPreview,
  playerFromPreview,
  starCodeConflict,
  starCodeShownServer,
  UID_PATTERN,
  previewIsEmpty,
  type UidPreview,
} from "./uid-import";
import { ApiError, editorApi } from "./editor-api";
import { hasCharacter } from "./passport-photo";
import {
  EMPTY_DRAFT,
  closestGroup,
  missingWanted,
  wantedGroups,
  type MarketCatalog,
} from "./market-board";

function piece(slot: string) {
  return { file: `p/${slot}.glb`, name: { eng: slot }, slot, hides: [], attach: null };
}

const manifest = readManifest({
  body: { file: "body.glb" },
  slots: [
    { id: "hat", label: { eng: "Hat" } },
    { id: "top", label: { eng: "Top" } },
    { id: "bottom", label: { eng: "Bottom" } },
    { id: "shoes", label: { eng: "Shoes" } },
    { id: "socks", label: { eng: "Socks" } },
  ],
  pieces: {
    "30": piece("hat"),
    "41": piece("top"),
    "60372": piece("top"),
    "60386": piece("bottom"),
    "60387": piece("shoes"),
    "60388": piece("socks"),
    "60536": piece("hat"),
    "60381": piece("hat"),
  },
}) as CharacterManifest;

function preview(change: Partial<UidPreview> = {}): UidPreview {
  return {
    uid: "700123456",
    server: "asia",
    name: "Pip Tester",
    planet: "Test Planet",
    neighbors: ["neighbor.501"],
    look: { pieces: [30, 41, 999] },
    market: {
      open: true,
      crops: [
        { id: "tomato", price: 31 },
        { id: "wheat", price: 9999 },
        { id: "ghost", price: 5 },
      ],
      shop: [
        { id: "furniture.1", price: 6 },
        { id: "furniture.2", price: null },
        { id: "furniture.3", price: 99_999_999 },
        { id: "furniture.4", price: 3 },
      ],
    },
    dropped: { pieces: 2, neighbors: 1, crops: 1, shop: 1 },
    ...change,
  };
}

const catalog: MarketCatalog = {
  crops: [
    { id: "tomato", name: "Tomato", min: 12, max: 48 },
    { id: "wheat", name: "Wheat", min: 6, max: 24 },
  ],
  goods: [
    { id: "furniture.1", name: "Lamp", kind: "furniture", shelf: "Daily", price: 100 },
    { id: "furniture.2", name: "Sofa", kind: "furniture", shelf: "Daily", price: 200 },
    { id: "furniture.3", name: "Rug", kind: "furniture", shelf: "Daily" },
  ],
  periods: [],
};

describe("playerFromPreview", () => {
  const draft = { name: "Old", uid: "", server: "", starCode: "", neighbor: "" };

  it("fills the draft from the profile", () => {
    expect(playerFromPreview(draft, preview())).toEqual({
      name: "Pip Tester",
      uid: "700123456",
      server: "asia",
      starCode: "",
      neighbor: "neighbor.501",
    });
  });

  it("keeps what is typed when the profile has nothing to add", () => {
    const typed = { name: "Mine", uid: "111111", server: "europe", starCode: "", neighbor: "neighbor.9" };
    const result = playerFromPreview(typed, preview({ name: "", server: null, neighbors: [] }));
    expect(result).toEqual({ ...typed, uid: "700123456" });
  });

  it("ignores a server the site does not know", () => {
    expect(playerFromPreview(draft, preview({ server: "mars" })).server).toBe("");
  });

  it("keeps a typed Star Code as it is when the profile is on another server", () => {
    const typed = { ...draft, server: "america", starCode: "USA-AB12CD34" };
    const result = playerFromPreview(typed, preview({ server: "asia" }));
    expect(result.starCode).toBe("USA-AB12CD34");
    expect(result.server).toBe("asia");
    expect(starCodeConflict(result.starCode, result.server)).toBe("asia");
  });

  it("cuts a long name to the passport limit", () => {
    expect(playerFromPreview(draft, preview({ name: "x".repeat(60) })).name).toHaveLength(24);
  });
});

describe("planetFromPreview", () => {
  it("keeps the current name when the profile has none", () => {
    expect(planetFromPreview(preview({ planet: "" }), "Mine", 40)).toBe("Mine");
    expect(planetFromPreview(preview({ planet: "y".repeat(80) }), "Mine", 40)).toHaveLength(40);
  });
});

describe("starCodeConflict", () => {
  it("names the imported server only when the code belongs to another one", () => {
    expect(starCodeConflict("USA-AB12CD34", "asia")).toBe("asia");
    expect(starCodeConflict("ASIA-AB12CD34", "asia")).toBeNull();
    expect(starCodeConflict("", "asia")).toBeNull();
    expect(starCodeConflict("OLD-PLANET", "asia")).toBeNull();
    expect(starCodeConflict("USA-AB12CD34", null)).toBeNull();
  });
});

describe("starCodeShownServer", () => {
  it("shows the prefix the code really has while it is rejected", () => {
    expect(starCodeShownServer("USA-1234567890", "asia")).toBe("america");
    expect(starCodeShownServer("ASIA-1234567890", "asia")).toBe("asia");
    expect(starCodeShownServer("", "asia")).toBe("asia");
    expect(starCodeShownServer("OLD-PLANET", "asia")).toBe("asia");
  });
});

describe("marketFromPreview star codes", () => {
  it("does not re-prefix a typed code and reports the imported server", () => {
    const start = { ...EMPTY_DRAFT, server: "america", starCode: "USA-AB12CD34" };
    const found = marketFromPreview(start, preview({ server: "asia" }), catalog);
    expect(found.draft.starCode).toBe("USA-AB12CD34");
    expect(found.draft.server).toBe("asia");
    expect(found.codeServer).toBe("asia");
  });

  it("reports nothing when the servers agree", () => {
    const start = { ...EMPTY_DRAFT, server: "asia", starCode: "ASIA-AB12CD34" };
    const found = marketFromPreview(start, preview({ server: "asia" }), catalog);
    expect(found.draft.starCode).toBe("ASIA-AB12CD34");
    expect(found.codeServer).toBeNull();
  });
});

describe("marketFromPreview", () => {
  it("fills crop prices and stall items the catalog knows and counts the rest", () => {
    const { draft, left, leftBy, planet } = marketFromPreview(EMPTY_DRAFT, preview(), catalog);
    expect(draft.prices).toEqual({ tomato: "31" });
    expect(draft.goods).toEqual(["furniture.1", "furniture.2", "furniture.3"]);
    expect(draft.goodPrices).toEqual({
      "furniture.1": "6",
      "furniture.2": "200",
      "furniture.3": "",
    });
    expect(draft.name).toBe("Pip Tester");
    expect(planet).toBe("Test Planet");
    expect(draft.server).toBe("asia");
    expect(left).toBe(2 + 1 + 1 + 1);
    expect(leftBy).toEqual({ crops: 3, shop: 2 });
  });

  it("keeps what is already in the draft", () => {
    const start = { ...EMPTY_DRAFT, name: "Mine", prices: { wheat: "10" }, goods: ["furniture.3"] };
    const { draft } = marketFromPreview(start, preview({ name: "", server: null }), catalog);
    expect(draft.name).toBe("Mine");
    expect(draft.prices).toEqual({ wheat: "10", tomato: "31" });
    expect(draft.goods).toEqual(["furniture.3", "furniture.1", "furniture.2"]);
  });
});

describe("lookFromPreview", () => {
  it("wears the pieces the studio has", () => {
    const found = lookFromPreview(manifest, preview());
    expect(found?.worn).toBeGreaterThanOrEqual(2);
    expect(found?.left).toBe(1 + 2);
    expect(found?.overlap).toBe(0);
    expect(found?.look.pieces).toMatchObject({ hat: 30, top: 41 });
  });

  it("never leaves the body bare", () => {
    const found = lookFromPreview(manifest, preview({ look: { pieces: [30] } }));
    const worn = resolveOutfit(manifest, found!.look).worn.map((entry) => entry.piece.id);
    expect(worn).toEqual(expect.arrayContaining([30, 60372, 60386, 60387, 60388]));
  });

  it("counts what the studio shows and reports pieces that share a slot", () => {
    const found = lookFromPreview(manifest, preview({ look: { pieces: [30, 60536, 41] } }));
    expect(found?.overlap).toBe(1);
    const shown = Object.values(found!.look.pieces).filter((id) => manifest.pieces[String(id)]);
    expect(found?.worn).toBe(shown.length);
  });

  it("answers nothing when no piece is known", () => {
    expect(lookFromPreview(manifest, preview({ look: { pieces: [999] } }))).toBeNull();
    expect(lookFromPreview(manifest, preview({ look: { pieces: [] } }))).toBeNull();
  });
});

describe("previewIsEmpty", () => {
  it("is true only when nothing came back", () => {
    const nothing = preview({
      server: null,
      name: "",
      planet: "",
      neighbors: [],
      look: { pieces: [] },
      market: { open: false, crops: [], shop: [] },
    });
    expect(previewIsEmpty(nothing)).toBe(true);
    expect(previewIsEmpty({ ...nothing, name: "Pip" })).toBe(false);
  });
});

describe("importProblem", () => {
  it("names each failure", () => {
    expect(importProblem(404)).toBe("notFound");
    expect(importProblem(504)).toBe("slow");
    expect(importProblem(429)).toBe("limited");
    expect(importProblem(429, 40)).toBe("limitedMinute");
    expect(importProblem(503)).toBe("off");
    expect(importProblem(422)).toBe("badUid");
    expect(importProblem(502)).toBe("unavailable");
    expect(importProblem(null)).toBe("unavailable");
  });
});

describe("importWait", () => {
  it("says about a minute for the minute limit", () => {
    expect(importWait(1)).toEqual({ problem: "limitedMinute", minutes: 1 });
    expect(importWait(60)).toEqual({ problem: "limitedMinute", minutes: 1 });
    expect(importWait(90)).toEqual({ problem: "limitedMinute", minutes: 1 });
  });

  it("counts minutes for the hour limit, rounding up", () => {
    expect(importWait(91)).toEqual({ problem: "limitedMinutes", minutes: 2 });
    expect(importWait(1500)).toEqual({ problem: "limitedMinutes", minutes: 25 });
    expect(importWait(3600)).toEqual({ problem: "limitedMinutes", minutes: 60 });
  });

  it("says try again tomorrow for the day limit", () => {
    expect(importWait(3601)).toEqual({ problem: "limitedDay", minutes: 0 });
    expect(importWait(86400)).toEqual({ problem: "limitedDay", minutes: 0 });
  });

  it("stays neutral when the wait is missing or unusable", () => {
    for (const wait of [undefined, null, 0, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(importWait(wait)).toEqual({ problem: "limited", minutes: 0 });
    }
    expect(importProblem(429, undefined)).toBe("limited");
  });

  it("only changes the answer for rate limits", () => {
    expect(importProblem(404, 5000)).toBe("notFound");
    expect(importProblem(null, 5000)).toBe("unavailable");
  });
});

describe("the wait from the server", () => {
  async function failWith(headers: Record<string, string>) {
    vi.stubGlobal(
      "fetch",
      async () => new Response(JSON.stringify({ detail: "Too many requests. Slow down." }), { status: 429, headers }),
    );
    try {
      await editorApi.importPlayerAnonymous("123456789");
    } catch (failure) {
      return failure as ApiError;
    } finally {
      vi.unstubAllGlobals();
    }
    throw new Error("The import should have failed.");
  }

  it("is kept on the error and turned into the matching message", async () => {
    const minute = await failWith({ "Retry-After": "45" });
    expect([minute.status, minute.retryAfter, importProblem(minute.status, minute.retryAfter)]).toEqual([429, 45, "limitedMinute"]);
    const hour = await failWith({ "Retry-After": "1800" });
    expect(importWait(hour.retryAfter)).toEqual({ problem: "limitedMinutes", minutes: 30 });
    const day = await failWith({ "Retry-After": "70000" });
    expect(importProblem(day.status, day.retryAfter)).toBe("limitedDay");
  });

  it("falls back to the neutral message when the header is missing or not a number", async () => {
    const none = await failWith({});
    expect(none.retryAfter).toBeUndefined();
    expect(importProblem(none.status, none.retryAfter)).toBe("limited");
    const date = await failWith({ "Retry-After": "Wed, 21 Oct 2026 07:28:00 GMT" });
    expect(date.retryAfter).toBeUndefined();
  });
});

describe("cleanUid", () => {
  it("drops spaces and dashes and keeps every digit", () => {
    expect(cleanUid(" 700 123-456 ")).toBe("700123456");
    expect(cleanUid("7001234567890")).toBe("7001234567890");
    expect(cleanUid("700\u2013123\u00a0456")).toBe("700123456");
    expect(cleanUid("\uff17\uff10\uff10\uff11\uff12\uff13\uff14\uff15\uff16")).toBe("700123456");
    expect(UID_PATTERN.test("\u06f7\u06f0\u06f0\u06f1\u06f2\u06f3")).toBe(false);
  });
});

describe("importOutcome", () => {
  it("says what was filled and what was not found", () => {
    const sparse = preview({ name: "", neighbors: [], market: { open: false, crops: [], shop: [] } });
    const outcome = importOutcome(sparse, ["name", "server", "neighbors", "prices"], { left: 0 });
    expect(outcome.filled).toEqual(["server"]);
    expect(outcome.missing).toEqual(["name", "neighbors", "prices"]);
  });

  it("finds every field on a full profile", () => {
    expect(foundFields(preview())).toEqual(["name", "planet", "server", "neighbors", "prices", "look"]);
  });
});

describe("friendsFromPreview", () => {
  it("keeps the order and stops at the number a profile holds", () => {
    const neighbors = ["neighbor.1010", "neighbor.1018", "neighbor.1017", "neighbor.5"];
    expect(friendsFromPreview(preview({ neighbors }))).toEqual(neighbors.slice(0, 3));
    expect(friendsFromPreview(preview({ neighbors: [] }))).toEqual([]);
  });
});

interface SharedCase {
  name: string;
  ids: number[];
  dropped: number;
  current: Look | null;
  expected: { look: Look; worn: number; left: number; overlap: number; replaced: boolean } | null;
}

const shared = JSON.parse(
  readFileSync(new URL("../../backend/tests/fixtures/look_cases.json", import.meta.url), "utf8"),
) as { manifest: unknown; cases: SharedCase[] };
const sharedManifest = readManifest(shared.manifest) as CharacterManifest;

describe("savedLookFromPreview", () => {
  for (const each of shared.cases) {
    it(`matches the shared case: ${each.name}`, () => {
      const found = savedLookFromPreview(
        sharedManifest,
        preview({ look: { pieces: each.ids }, dropped: { pieces: each.dropped, neighbors: 0, crops: 0, shop: 0 } }),
        each.current,
      );
      if (each.expected === null) {
        expect(found).toBeNull();
        return;
      }
      expect(found).toEqual(each.expected);
    });
  }

  it("gives a saved look the passport card picks up and dresses the imported pieces", () => {
    const found = savedLookFromPreview(sharedManifest, preview({ look: { pieces: [10, 20] } }), null);
    expect(found).not.toBeNull();
    const look = (found as NonNullable<typeof found>).look;
    expect(hasCharacter(look)).toBe(true);
    const worn = resolveOutfit(sharedManifest, look).worn.map((entry) => entry.piece.id);
    expect(worn).toEqual(expect.arrayContaining([10, 20, 60386, 60387, 60388]));
    expect(hasCharacter({ pieces: {} })).toBe(false);
  });
});

describe("count wording", () => {
  it("picks the singular by an exact match so no locale's plural rules are needed", () => {
    const messages = JSON.parse(readFileSync(new URL("../messages/eng.json", import.meta.url), "utf8")) as {
      uidImport: Record<string, unknown>;
      studio: { uid: { worn: string } };
    };
    const counted = [
      ...Object.values(messages.uidImport.left as Record<string, string>),
      messages.uidImport.overlap as string,
      messages.studio.uid.worn,
    ];
    for (const text of counted) {
      expect(text).toContain("plural, =1 {");
      expect(text).not.toContain("plural, one");
    }
  });
});

describe("marketFromPreview against this week's required crops", () => {
  const weekly: MarketCatalog = {
    ...catalog,
    crops: [...catalog.crops, { id: "rice", name: "Rice", min: 5, max: 30 }],
    periods: [{ start: "2026-12-14T06:00:00", end: "2026-12-21T05:59:59", groups: [["tomato", "rice"]] }],
  };
  const inWeek = Date.UTC(2026, 11, 16, 12, 0);

  it("reports the required crops the import left without a price", () => {
    const start = { ...EMPTY_DRAFT, server: "asia" };
    const { draft } = marketFromPreview(start, preview(), weekly);
    const groups = wantedGroups(weekly.periods, "asia", inWeek);
    const group = groups[closestGroup(groups, draft.prices)];
    expect(missingWanted(draft, weekly, group).map((crop) => crop.id)).toEqual(["rice"]);
  });

  it("does not require imported crops that are not this week's", () => {
    const start = { ...EMPTY_DRAFT, server: "asia", prices: { wheat: "10" } };
    const { draft } = marketFromPreview(start, preview(), weekly);
    const required = wantedGroups(weekly.periods, "asia", inWeek)[0];
    expect(required).not.toContain("wheat");
    expect(missingWanted(draft, weekly, required).map((crop) => crop.id)).toEqual(["rice"]);
  });
});
