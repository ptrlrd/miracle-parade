import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import eng from "@/messages/eng.json";
import type { StarMark } from "./stars-store";

const held = vi.hoisted(() => ({ found: true, mark: { level: 0, radiant: false } as StarMark }));

vi.mock("./found-store", async (original) => ({
  ...(await original<typeof import("./found-store")>()),
  useFound: () => ({ found: held.found, toggle: () => {} }),
}));

vi.mock("./stars-store", async (original) => ({
  ...(await original<typeof import("./stars-store")>()),
  useStars: () => ({ mark: held.mark, set: () => {} }),
}));

import { RadiantToggle, StarsCycle, StarsRow } from "./CreatureStars";

const html = (node: ReactNode) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="eng" messages={eng}>
      {node}
    </NextIntlClientProvider>,
  );

const toggle = (kind: "critter" | "crop" | "recipe" = "critter") =>
  html(<RadiantToggle id="critter.1" kind={kind} name="Grass Carp" />);

describe("Radiant toggle on cards and rows", () => {
  beforeEach(() => {
    held.found = true;
    held.mark = { level: 0, radiant: false };
  });

  it("offers to mark a found creature, then says it is Radiant and offers to remove it", () => {
    expect(toggle()).toContain('aria-pressed="false"');
    expect(toggle()).toContain('aria-label="Grass Carp: mark as Radiant"');
    held.mark = { level: 2, radiant: true };
    expect(toggle()).toContain('aria-pressed="true"');
    expect(toggle()).toContain('aria-label="Grass Carp: Radiant. Tap to remove"');
  });

  it("stays away until the creature is found, and from crops and dishes", () => {
    expect(toggle("crop")).toBe("");
    expect(toggle("recipe")).toBe("");
    expect(html(<StarsRow id="crop.1" kind="crop" name="Radish" />)).toBe("");
    held.found = false;
    expect(toggle()).toBe("");
    expect(html(<StarsRow id="critter.1" kind="critter" name="Grass Carp" />)).toBe("");
  });

  it("shows a row's stars beside the toggle, and the toggle alone without stars", () => {
    const row = () => html(<StarsRow id="critter.1" kind="critter" name="Grass Carp" />);
    expect(row()).not.toContain("star</span>");
    expect(row()).toContain("mark as Radiant");
    held.mark = { level: 3, radiant: false };
    expect(row()).toContain("3 stars</span>");
    expect(row()).toContain('aria-pressed="false"');
  });

  it("keeps Radiant out of the star button's own label", () => {
    held.mark = { level: 3, radiant: true };
    expect(html(<StarsCycle id="critter.1" name="Grass Carp" />)).toContain(
      'aria-label="Grass Carp: 3 stars. Tap to change to No stars"',
    );
  });
});
