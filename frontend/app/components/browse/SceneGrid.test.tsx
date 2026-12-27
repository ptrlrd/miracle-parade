import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import eng from "@/messages/eng.json";
import type { FoundMap } from "@/app/components/found/found-store";
import type { BrowseCard } from "./types";

const visitor = vi.hoisted(() => ({ signedIn: false, marks: {} as Record<string, string> }));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@/app/components/account/tracking", async (original) => ({
  ...(await original<typeof import("@/app/components/account/tracking")>()),
  useCanTrack: () => visitor.signedIn,
}));

vi.mock("@/app/components/found/found-store", async (original) => {
  const store = await original<typeof import("@/app/components/found/found-store")>();
  const map = () => visitor.marks as FoundMap;
  return {
    ...store,
    useFoundMap: map,
    useFoundAmong: (ids: readonly string[]) => ids.filter((id) => id in map()).length,
    useFoundTally: (kinds: readonly string[]) => Object.values(map()).filter((kind) => kinds.includes(kind)).length,
  };
});

import { SceneCard } from "./SceneGrid";

const quiet = () => {};
const handlers = { onPointerEnter: quiet, onPointerLeave: quiet, onFocus: quiet, onBlur: quiet };

function card(more: Partial<BrowseCard> = {}): BrowseCard {
  return {
    id: "furniture-set.nook",
    kind: "furniture-set",
    slug: "nook",
    href: "/furniture-sets/nook",
    name: "Nook",
    description: "",
    art: { kind: "furniture-set", id: "furniture-set.nook", icon: "https://pictures.test/piece.webp" },
    catalogNo: 1,
    pieceIds: ["furniture.1", "furniture.2", "furniture.3"],
    fields: { count: { type: "text", text: "3 pieces" } },
    ...more,
  };
}

const html = (item: BrowseCard) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="eng" messages={eng}>
      <SceneCard item={item} handlers={handlers} />
    </NextIntlClientProvider>,
  );

describe("furniture set card", () => {
  beforeEach(() => {
    visitor.signedIn = false;
    visitor.marks = {};
  });

  it("leads with the scene picture, or with the piece icon when the set has no picture", () => {
    const scene = { card: "https://pictures.test/nook-640.webp", full: "https://pictures.test/nook.webp" };
    expect(html(card({ scene }))).toContain(scene.full);
    expect(html(card({ scene }))).not.toContain("piece.webp");
    expect(html(card())).toContain("piece.webp");
  });

  it("shows only the piece count to a signed-out visitor, even with marks left on the device", () => {
    visitor.marks = { "furniture.1": "furniture" };
    expect(html(card())).toContain("3 pieces");
    expect(html(card())).not.toContain("Found");
  });

  it("counts a signed-in visitor's marked pieces of this set only", () => {
    visitor.signedIn = true;
    visitor.marks = { "furniture.1": "furniture", "furniture.3": "furniture", "furniture.9": "furniture" };
    expect(html(card())).toContain("Found 2 of 3");
    visitor.marks = { "furniture.9": "furniture" };
    expect(html(card())).toContain("Found 0 of 3");
  });

  it("shows no count until some furniture is marked", () => {
    visitor.signedIn = true;
    visitor.marks = { "critter.1": "critter" };
    expect(html(card())).not.toContain("Found");
  });
});
