import { describe, expect, it } from "vitest";
import eng from "@/messages/eng.json";
import { CARD_ACTIVITIES, MAX_CARD_ACTIVITIES, cardActivity } from "./activities";
import { isTrustedPictureUrl } from "./hosts";
import { marketCardModel, type MarketCardSource } from "./market";
import { activityPlan, textUnits } from "./market-render";
import type { Translate } from "./model";

const t: Translate = (key) =>
  String(key.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown>)[part], eng));

const source: MarketCardSource = {
  id: "sample",
  kind: "minimal",
  name: "Moonbeam",
  server: "america",
  starCode: "USA-MOONBEAM",
  savedAt: "2026-12-01T12:00:00Z",
  utcOffset: 0,
  priceChangeHours: [],
  crops: [],
  shop: [],
};

const model = (activities?: string[]) => marketCardModel({ ...source, activities }, t, String);

describe("card activities", () => {
  it("has a unique id and an English label for each", () => {
    const ids = CARD_ACTIVITIES.map((activity) => activity.id);
    expect(new Set(ids).size).toBe(ids.length);
    const labels = eng.marketBoard.card.activities as Record<string, string>;
    for (const id of ids) expect(labels[id]).toBeTruthy();
  });

  it("uses only trusted PNG pictures", () => {
    for (const activity of CARD_ACTIVITIES) {
      if (activity.icon) {
        expect(isTrustedPictureUrl(activity.icon)).toBe(true);
        expect(activity.icon).toMatch(/\.png$/);
      }
    }
  });

  it("shows nothing when none are chosen", () => {
    expect(model().activities).toEqual([]);
    expect(model([]).activities).toEqual([]);
  });

  it("keeps the first three in order and drops repeats and unknown ids", () => {
    const shown = model(["fishing", "fishing", "nonsense", "cooking", "decorating", "farming"]).activities;
    expect(shown.map((activity) => activity.name)).toEqual(["Fishing", "Cooking", "Decorating"]);
    expect(shown).toHaveLength(MAX_CARD_ACTIVITIES);
  });

  it("finds an activity by id", () => {
    expect(cardActivity("fishing")?.id).toBe("fishing");
    expect(cardActivity("nope")).toBeUndefined();
  });
});

describe("activityPlan", () => {
  const short = ["Fishing", "Cooking", "Decorating"];
  const long = ["Visiting friends", "Flower breeding", "Bazaar games"];

  it("keeps the heading and the largest size when short labels fit", () => {
    const plan = activityPlan(short, "Hobbies", 870, 30, 18);
    expect(plan.size).toBe(30);
    expect(plan.heading).toBe(true);
  });

  it("drops the heading before it shrinks the labels below three quarters of the largest size", () => {
    const plan = activityPlan(long, "Hobbies", 870, 30, 18);
    expect(plan.size).toBeGreaterThanOrEqual(23);
  });

  it("wraps to two lines on the tall card when one line would be small", () => {
    const plan = activityPlan(long, "Hobbies", 680, 34, 20, 28);
    expect(plan.wrapWidth).not.toBeNull();
    expect(plan.size).toBe(28);
    expect(plan.height).toBeLessThanOrEqual(62);
  });

  it("never goes below the smallest size when it cannot wrap", () => {
    const plan = activityPlan(["W".repeat(30), "W".repeat(30), "W".repeat(30)], "Hobbies", 600, 30, 18);
    expect(plan.size).toBe(18);
    expect(plan.names.every((name) => name.endsWith("â€¦"))).toBe(true);
  });
});

describe("the strip with the three longest labels", () => {
  const labels = (["visitingFriends", "flowerBreeding", "beachcombing"] as const).map(
    (id) => eng.marketBoard.card.activities[id],
  );
  const shapes = [
    { name: "wide", room: 850, largest: 30, smallest: 18, wrap: undefined },
    { name: "minimal", room: 850, largest: 30, smallest: 18, wrap: undefined },
    { name: "tall", room: 956, largest: 46, smallest: 28, wrap: 36 },
  ];
  for (const shape of shapes) {
    it(`keeps every label whole, never clipped, on the ${shape.name} card`, () => {
      const plan = activityPlan(labels, eng.marketBoard.card.activities.label, shape.room, shape.largest, shape.smallest, shape.wrap);
      expect(plan.names).toEqual(labels);
      if (shape.name !== "tall") expect(plan.wrapWidth).toBeNull();
      expect(plan.size).toBeGreaterThanOrEqual(shape.wrap ? 30 : Math.ceil(shape.largest * 0.7));
      expect(plan.names.some((name) => name.includes("…"))).toBe(false);
      if (plan.wrapWidth) {
        for (const word of labels.flatMap((label) => label.split(" "))) {
          expect(textUnits(word) * plan.size).toBeLessThanOrEqual(plan.wrapWidth);
        }
      }
    });
  }
});
