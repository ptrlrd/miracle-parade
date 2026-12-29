import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_PREFS } from "@/app/components/character/studio-prefs-store";
import { readManifest, type CharacterManifest, type Look } from "@/lib/character";
import { withNeighborSets } from "@/lib/neighbor-sets";
import type { PieceOffers } from "@/lib/piece-offers";
import { studioPolicy } from "@/lib/studio-policy";
import { createStudioState } from "@/lib/studio-state";
import eng from "@/messages/eng.json";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
  useRouter: () => ({ push: () => {} }),
}));

import { PieceWhere } from "./DetailsDialog";
import { PieceCard } from "./PieceCards";
import { SetCard } from "./SetGrid";
import { CardPicture } from "./ShareDialog";
import { StudioContext, type StudioValue } from "./studio-context";
import { NoResults, WardrobePanel } from "./WardrobePanel";
import { WearingList } from "./WearingSheet";

const piece = (slot: string, extra: Record<string, unknown> = {}) => ({
  file: `p/${slot}.glb`,
  name: { eng: slot },
  slot,
  hides: [],
  attach: null,
  ...extra,
});

const mobai = withNeighborSets(
  readManifest({
    body: { file: "b/1007.glb" },
    slots: ["dress", "top", "bottom", "hat"].map((id) => ({ id, label: { eng: id } })),
    pieces: { "900": piece("top", { starter: true }), "1": piece("dress", { blocks: ["top"] }), "2": piece("hat"), "3": piece("top") },
    defaults: { top: 900 },
  }) as CharacterManifest,
  { stars: { name: "Realm of Stars", pieces: [1, 2, 7, 8, 9] } },
);
const offers: PieceOffers = {
  shops: ["Neighbor Wardrobe", "Loomix Mart"],
  currencies: ["Neighbor Outfit Tokens", "Footprints"],
  neighbors: { 1: [0, 2330, 0] },
  you: { 1: [1, 7000, 1], 2: [1] },
};
const person = { id: 1007, slug: "mobai", size: "big" as const, name: "Mobai", icon: null };

function studio(look: Look, change: Partial<StudioValue> = {}): StudioValue {
  return {
    manifest: mobai,
    wardrobe: {
      1: { name: "Realm of Stars Ballgown", slug: "ballgown" },
      2: { name: "Starry Hat", slug: "starry-hat" },
      3: { name: "Plain Top", slug: "plain-top" },
    },
    sets: { stars: { name: "Realm of Stars", pieces: [1, 2, 7, 8, 9] } },
    offers,
    wearer: "neighbors",
    state: { ...createStudioState(mobai, null, null), look },
    send: () => {},
    toggle: () => {},
    pending: new Set(),
    saved: null,
    prefs: DEFAULT_PREFS,
    index: null,
    worn: [],
    openDialog: () => {},
    announce: () => {},
    policy: studioPolicy(person),
    person,
    ...change,
  };
}

const text = (html: string) =>
  html
    .replace(/<[^>]+>/g, " ")
    .replaceAll("&#x27;", "'")
    .replaceAll("&quot;", '"')
    .replace(/\s+/g, " ")
    .trim();

function draw(node: ReactNode, value = studio({ pieces: {} })): string {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="eng" messages={eng} timeZone="UTC">
      <StudioContext.Provider value={value}>{node}</StudioContext.Provider>
    </NextIntlClientProvider>,
  );
}

const panel = (look: Look) =>
  draw(<WardrobePanel tab="sets" onTab={() => {}} onSearching={() => {}} />, studio(look));
const tabsOf = (html: string) =>
  [...html.matchAll(/<button[^>]*role="tab"[^>]*>(.*?)<\/button>/g)].map(([, inner]) => text(inner));

describe("the clothes tabs", () => {
  it("have words, give headwear its own tab and leave empty ones out", () => {
    expect(tabsOf(panel({ pieces: {} }))).toEqual(["Outfit sets", "Headwear", "One-piece", "Tops"]);
  });

  it("say where something is worn", () => {
    expect(tabsOf(panel({ pieces: { hat: 2 } }))).toEqual([
      "Outfit sets",
      "Headwear wearing something here",
      "One-piece",
      "Tops",
    ]);
  });
});

describe("cards", () => {
  it("count a Neighbor's share of a set and hide the details button until it is worn", () => {
    const off = draw(<ul><SetCard set={mobai.sets[0]} worn={false} /></ul>);
    expect(text(off)).toContain("2 of 5 pieces");
    expect(off).not.toContain("data-card-info");
    expect(draw(<ul><SetCard set={mobai.sets[0]} worn /></ul>)).toContain("data-card-info");
  });

  it("show a spinner until the piece is on the character, then the check", () => {
    const card = <ul><PieceCard piece={mobai.pieces["2"]} worn /></ul>;
    const waiting = draw(card, studio({ pieces: { hat: 2 } }, { pending: new Set([2]) }));
    expect(waiting).toContain('data-mark="pending"');
    expect(waiting).toContain('aria-busy="true"');
    const done = draw(card, studio({ pieces: { hat: 2 } }));
    expect(done).toContain('data-mark="worn"');
    expect(done).not.toContain("aria-busy");
  });
});

describe("where to get a piece", () => {
  it("shows the Neighbor's price first and the player's marked as such", () => {
    expect(text(draw(<PieceWhere id={1} />))).toBe(
      "Where to get it Neighbor Wardrobe: 2,330 Neighbor Outfit Tokens For yourself: Loomix Mart, 7,000 Footprints",
    );
  });

  it("does not pass the player's shop off as the Neighbor's", () => {
    expect(text(draw(<PieceWhere id={2} />))).toBe(
      "Where to get it We don't know where to get this yet. For yourself: Loomix Mart",
    );
  });

  it("shows the player only their own price", () => {
    expect(text(draw(<PieceWhere id={1} />, studio({ pieces: {} }, { wearer: "you", person: null })))).toBe(
      "Where to get it Loomix Mart: 7,000 Footprints",
    );
  });

  it("adds up the outfit and says what is not counted", () => {
    const shown = text(draw(<WearingList pieces={[mobai.pieces["1"], mobai.pieces["2"]]} />));
    expect(shown).toContain("Everything else is Mobai's own.");
    expect(shown).toContain("All of it: 2,330 Neighbor Outfit Tokens");
    expect(shown).toContain("Not counting 1 piece without a shop price.");
    expect(text(draw(<WearingList pieces={[]} />))).toBe(
      "Mobai is wearing their own clothes. Pick something to try it on.",
    );
  });
});

describe("dead ends", () => {
  it("offers a way out of an empty search", () => {
    expect(text(draw(<NoResults query=" zzzz " onClear={() => {}} />))).toBe('No clothes match "zzzz". Clear search');
  });

  it("offers another try when the share picture fails", () => {
    const failed = draw(<CardPicture picture={{ status: "failed" }} alt="" onRetry={() => {}} />);
    expect(text(failed)).toBe("The picture didn't work this time. Your link still does. Try again");
    expect(failed).toContain('role="alert"');
    expect(draw(<CardPicture picture={{ status: "making" }} alt="" onRetry={() => {}} />)).not.toContain("<button");
  });
});
