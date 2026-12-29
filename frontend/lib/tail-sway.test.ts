import { describe, expect, it } from "vitest";
import { swayAngle, swayPart, type SwayBone } from "./tail-sway";

const DEGREES = 180 / Math.PI;
const SECONDS = Array.from({ length: 6000 }, (_, at) => at / 60);

function bone(part: SwayBone["part"], extra: Partial<SwayBone> = {}): SwayBone {
  return { part, side: 0, link: 0, links: 1, ...extra };
}

function widest(part: SwayBone["part"], links: number): number {
  return Math.max(
    ...SECONDS.map((at) =>
      Math.abs(
        Array.from({ length: links }, (_, link) => swayAngle(at, bone(part, { link, links }))).reduce(
          (sum, angle) => sum + angle,
          0,
        ),
      ),
    ),
  );
}

describe("which bones sway", () => {
  it("finds the tail and ear bones the Neighbor skeletons use", () => {
    expect(["Tail_B_A01", "TailB_CB_A03", "Tail_A_A02"].map(swayPart)).toEqual(["tail", "tail", "tail"]);
    expect(["Ear_L_A01", "EarS_R_A02"].map(swayPart)).toEqual(["ear", "ear"]);
  });

  it("leaves every other bone alone", () => {
    const others = ["Bip001 Head", "Bip001 L Forearm", "ForearmTwist_L_A01", "BeardF_L_A01", "HairF_L_A01", "N_bare_tail_501"];
    expect(others.map(swayPart)).toEqual(others.map(() => null));
  });
});

describe("how far they sway", () => {
  it("moves a whole tail visibly but never more than 13 degrees, however many bones it has", () => {
    for (const links of [2, 4, 8]) {
      const reach = widest("tail", links) * DEGREES;
      expect(reach).toBeGreaterThan(4);
      expect(reach).toBeLessThanOrEqual(13);
    }
  });

  it("keeps ears within 12 degrees", () => {
    const reach = widest("ear", 2) * DEGREES;
    expect(reach).toBeGreaterThan(4);
    expect(reach).toBeLessThanOrEqual(12);
  });

  it("starts from rest and never jumps between frames", () => {
    for (const part of ["tail", "ear"] as const) {
      expect(swayAngle(0, bone(part))).toBeCloseTo(0, 10);
      const steps = SECONDS.slice(1).map((at) => Math.abs(swayAngle(at, bone(part)) - swayAngle(at - 1 / 60, bone(part))));
      expect(Math.max(...steps) * DEGREES).toBeLessThan(1.5);
    }
  });

  it("does not repeat from one swing to the next, and the ears do not twitch together", () => {
    const tail = bone("tail");
    const drift = SECONDS.filter((at) => at > 5 && at < 60).map((at) => Math.abs(swayAngle(at, tail) - swayAngle(at + 3.9, tail)));
    expect(Math.max(...drift) * DEGREES).toBeGreaterThan(1);
    const apart = SECONDS.map((at) => Math.abs(swayAngle(at, bone("ear")) - swayAngle(at, bone("ear", { side: 1 }))));
    expect(Math.max(...apart) * DEGREES).toBeGreaterThan(5);
  });
});
