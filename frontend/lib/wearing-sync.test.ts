import { describe, expect, it } from "vitest";
import { WEARING_MAX } from "./profile-details";
import { wearingSignature, wearingUpdate } from "./wearing-sync";

const slots = [
  { id: "hair", bodyLook: true },
  { id: "eyes", bodyLook: true },
  { id: "top", bodyLook: false },
  { id: "shoes", bodyLook: false },
];
const base = {
  signedIn: true,
  current: [] as string[],
  slots,
  refOf: (id: number) => `clothing.${id}`,
  known: () => true,
};

describe("wearingUpdate", () => {
  it("derives refs from clothing slots and skips body slots", () => {
    expect(wearingUpdate({ ...base, look: { pieces: { hair: 1, eyes: 2, top: 30, shoes: 40 } } })).toEqual([
      "clothing.30",
      "clothing.40",
    ]);
  });

  it("leaves out pieces the site does not know", () => {
    const refs = wearingUpdate({ ...base, known: (ref) => ref === "clothing.40", look: { pieces: { top: 30, shoes: 40 } } });
    expect(refs).toEqual(["clothing.40"]);
  });

  it("caps at the list maximum", () => {
    const many = Array.from({ length: WEARING_MAX + 5 }, (_, at) => ({ id: `s${at}`, bodyLook: false }));
    const pieces = Object.fromEntries(many.map((slot, at) => [slot.id, at + 1]));
    const refs = wearingUpdate({ ...base, slots: many, look: { pieces } });
    expect(refs).toHaveLength(WEARING_MAX);
  });

  it("makes no call when signed out or without a profile", () => {
    const look = { pieces: { top: 30 } };
    expect(wearingUpdate({ ...base, signedIn: false, look })).toBeNull();
    expect(wearingUpdate({ ...base, current: null, look })).toBeNull();
  });

  it("keeps a hand-made list when there is no character or no clothing on it", () => {
    expect(wearingUpdate({ ...base, current: ["clothing.9"], look: null })).toBeNull();
    expect(wearingUpdate({ ...base, current: ["clothing.9"], look: { pieces: { hair: 1 } } })).toBeNull();
  });

  it("makes no call when the list already matches", () => {
    expect(wearingUpdate({ ...base, current: ["clothing.30"], look: { pieces: { top: 30 } } })).toBeNull();
  });
});

describe("wearingSignature", () => {
  it("changes with the user and the look", () => {
    const a = wearingSignature("u1", { pieces: { top: 1 } });
    expect(a).not.toBe(wearingSignature("u2", { pieces: { top: 1 } }));
    expect(a).not.toBe(wearingSignature("u1", { pieces: { top: 2 } }));
  });
});
