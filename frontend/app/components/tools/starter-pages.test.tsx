import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { BlueprintGallery } from "@/app/components/blueprints/BlueprintGallery";
import { OutfitIdeas } from "@/app/components/blueprints/OutfitIdeas";
import type { Blueprint, BlueprintPage } from "@/lib/blueprints";
import { NO_TAGS } from "@/lib/blueprints";
import type { TopCatch } from "@/lib/editor-api";
import type { FinderStarter } from "@/lib/item-finder";
import eng from "@/messages/eng.json";
import type { OutfitSet } from "@/types/game-data";
import { CatchRecords } from "./CatchRecords";
import { ItemFinder } from "./ItemFinder";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
  useRouter: () => ({}),
  usePathname: () => "/",
}));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(), usePathname: () => "/", useRouter: () => ({}) }));

const served = (node: ReactNode) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="eng" messages={eng as never} timeZone="UTC">
      {node}
    </NextIntlClientProvider>,
  );
const words = (markup: string) => markup.replace(/<[^>]*>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ").trim();

describe("tools before their scripts run", () => {
  it("sends the item finder with its suggestions and one opened example", () => {
    const starter: FinderStarter = {
      suggestions: [{ key: "forage.1", name: "Stone" }, { key: "forage.2", name: "Tree Sap" }],
      example: {
        key: "forage.2",
        name: "Tree Sap",
        kind: "forage",
        href: "/gallery/tree-sap",
        sources: [{ type: "note", label: "Dropped when chopping", detail: "Ginkgo" }],
        uses: [{ type: "recipe", label: "Nook Bed", href: "/furniture/nook-bed", qty: 3 }],
      },
    };
    const markup = served(<ItemFinder starter={starter} />);
    expect(words(markup)).toContain("Most used materials Stone Tree Sap For example Tree Sap");
    expect(words(markup)).toContain("Dropped when chopping Ginkgo");
    expect(markup).toContain('href="/furniture/nook-bed"');
    expect(markup).not.toContain(eng.itemFinder.loading);
    expect(served(<ItemFinder />)).toContain(eng.itemFinder.loading);
  });

  it("sends the records it already has", () => {
    const record = {
      id: "1",
      sizeCm: 190,
      name: null,
      caughtOn: "2026-12-20",
      caughtAt: "2026-12-20T05:49:10Z",
      creature: { id: "critter.1", slug: "arapaima", name: { eng: "Arapaima" }, category: "fish", icon: null },
    } as unknown as TopCatch;
    const markup = served(<CatchRecords creatures={[]} first={[record]} />);
    expect(words(markup)).toMatch(/Arapaima .*190 cm/);
    expect(markup).toContain('href="/gallery/arapaima"');
    expect(markup).not.toContain(eng.catchRecords.loading);
    expect(served(<CatchRecords creatures={[]} />)).toContain(eng.catchRecords.loading);
  });

  it("sends the first page of outfits, or says that none are shared yet", () => {
    const page = (items: Blueprint[]): BlueprintPage => ({ items, total: items.length, page: 1, pageSize: 24, facets: { places: {}, styles: {}, sizes: { small: 0, medium: 0, large: 0 } } });
    const outfit = {
      id: "a1", kind: "outfit", look: "", lookCard: null, server: "", title: "Snow day", code: "", note: "", creator: "Pim", placeTags: [], styleTags: [], pieces: [], pieceCount: 0,
      image: null, images: [], by: null, remixOf: null, comments: 0, likes: 0, sharedOn: "2026-12-20",
    } as Blueprint;
    const gallery = (first: BlueprintPage | null) => served(<BlueprintGallery tags={NO_TAGS} kind="outfit" first={first} />);
    expect(words(gallery(page([outfit])))).toContain("Snow day");
    expect(gallery(page([outfit]))).not.toContain(eng.blueprints.loading);
    expect(words(gallery(page([])))).toContain(words(eng.blueprintSocial.emptyOutfits));
    expect(gallery(null)).toContain(eng.blueprints.loading);
  });

  it("offers full sets to start from while no outfit is shared", () => {
    const set = { id: "outfit-set.1", slug: "wonky-cat-witch", kind: "outfit-set", name: { eng: "Wonky Cat Witch" }, pieces: [1, 2].map((n) => ({ kind: "clothing", id: `clothing.${n}` })) } as unknown as OutfitSet;
    const markup = served(<OutfitIdeas sets={[set]} />);
    expect(words(markup)).toContain("Wonky Cat Witch 2 pieces");
    expect(markup).toContain('href="/outfit-sets/wonky-cat-witch"');
    expect(served(<OutfitIdeas sets={[]} />)).toBe("");
  });
});
