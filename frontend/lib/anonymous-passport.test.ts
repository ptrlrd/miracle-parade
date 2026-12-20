import { describe, expect, it } from "vitest";
import {
  DEFAULT_PORTRAIT_RECIPE,
  EMPTY_DRAFT,
  PASSPORT_IMPORT_FIELDS,
  bodyFromState,
  checkDraft,
  daysLeft,
  draftFromPreview,
  draftFromState,
  withLook,
} from "@/lib/anonymous-passport";
import type { AnonymousPassportState } from "@/lib/editor-api";
import { readRecipe } from "@/lib/passport-recipe";
import type { UidPreview } from "@/lib/uid-import";

const STATE: AnonymousPassportState = {
  token: "A".repeat(22),
  player: { name: "Pip", uid: "800712398", server: "asia", starCode: "", neighbor: "neighbor.yuzu" },
  planetName: "Moonlit",
  friends: ["neighbor.heyu"],
  showUid: true,
  shape: "tall",
  theme: "night",
  hasUid: true,
  kind: "passport",
  expiresAt: "2026-12-30T00:00:00+00:00",
  look: null,
};

const PREVIEW: UidPreview = {
  uid: "700123456",
  server: "europe",
  name: "Imported",
  planet: "Imported Planet",
  neighbors: ["neighbor.501", "neighbor.502", "neighbor.503", "neighbor.504"],
  look: { pieces: [90001] },
  market: { open: false, crops: [], shop: [] },
  dropped: { pieces: 0, neighbors: 0, crops: 0, shop: 0 },
};

describe("the default portrait recipe", () => {
  it("is a valid recipe with no pose and the first frame", () => {
    expect(readRecipe(DEFAULT_PORTRAIT_RECIPE)).toEqual(DEFAULT_PORTRAIT_RECIPE);
    expect(DEFAULT_PORTRAIT_RECIPE.pose).toBeNull();
    expect(DEFAULT_PORTRAIT_RECIPE.at).toBe(0);
  });
});

describe("checkDraft", () => {
  const draft = { ...EMPTY_DRAFT, name: "  Pip  ", uid: "800712398", server: "asia" };

  it("needs an in-game name", () => {
    expect(checkDraft({ ...draft, name: "  " })).toEqual({ ok: false, field: "name" });
  });

  it("flags a bad UID and a Star Code for another server", () => {
    expect(checkDraft({ ...draft, uid: "12ab" })).toEqual({ ok: false, field: "uid" });
    expect(checkDraft({ ...draft, starCode: "EUR-ABCD1234" })).toEqual({ ok: false, field: "starCode" });
  });

  it("builds the request body and keeps the UID off unless there is one", () => {
    const made = checkDraft({ ...draft, showUid: true, friends: ["a", "b", "c", "d"], planetName: " Moon " });
    expect(made.ok).toBe(true);
    if (!made.ok) return;
    expect(made.body.player.name).toBe("Pip");
    expect(made.body.planetName).toBe("Moon");
    expect(made.body.friends).toHaveLength(3);
    expect(made.body.showUid).toBe(true);
    const noUid = checkDraft({ ...draft, uid: "", showUid: true });
    expect(noUid.ok && noUid.body.showUid).toBe(false);
  });
});

describe("state and drafts", () => {
  it("round trips the saved state", () => {
    const draft = draftFromState(STATE);
    const made = checkDraft(draft);
    expect(made.ok && made.body).toEqual(bodyFromState(STATE, {}));
  });

  it("changes one choice and keeps the rest", () => {
    expect(bodyFromState(STATE, { theme: "paper" })).toMatchObject({
      theme: "paper",
      shape: "tall",
      showUid: true,
      friends: ["neighbor.heyu"],
    });
  });

  it("fills a draft from an import and keeps what the import lacks", () => {
    const filled = draftFromPreview({ ...EMPTY_DRAFT, starCode: "", theme: "sunset" }, PREVIEW);
    expect(filled).toMatchObject({
      name: "Imported",
      uid: "700123456",
      server: "europe",
      planetName: "Imported Planet",
      neighbor: "neighbor.501",
      theme: "sunset",
    });
    expect(filled.friends).toEqual(["neighbor.501", "neighbor.502", "neighbor.503"]);
    const kept = draftFromPreview(
      { ...EMPTY_DRAFT, name: "Mine", friends: ["neighbor.9"] },
      { ...PREVIEW, name: "", planet: "", neighbors: [], server: null },
    );
    expect(kept).toMatchObject({ name: "Mine", planetName: "", friends: ["neighbor.9"], uid: "700123456" });
  });
});

describe("withLook", () => {
  const body = bodyFromState(STATE, {});

  it("sends the outfit only when one was imported", () => {
    const look = { pieces: { hat: 10 } };
    expect(withLook(body, look)).toEqual({ ...body, look });
    expect(withLook(body, null)).toBe(body);
    expect("look" in bodyFromState(STATE, { shape: "wide" })).toBe(false);
  });
});

describe("daysLeft", () => {
  it("counts whole days and never goes below zero", () => {
    const end = Date.parse("2026-12-30T00:00:00+00:00");
    expect(daysLeft(STATE.expiresAt, end - 1)).toBe(1);
    expect(daysLeft(STATE.expiresAt, end - 5 * 86_400_000)).toBe(5);
    expect(daysLeft(STATE.expiresAt, end + 1000)).toBe(0);
    expect(daysLeft("nope", end)).toBe(0);
  });
});

describe("visitor import fields", () => {
  it("lists only what the visitor form shows", () => {
    expect(PASSPORT_IMPORT_FIELDS).not.toContain("planet");
    expect(PASSPORT_IMPORT_FIELDS).toEqual(["name", "server", "neighbors"]);
  });
});
