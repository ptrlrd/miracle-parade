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

import { SetComplete } from "@/app/components/found";
import { BrowseTable } from "./BrowseResults";
import { SceneCard } from "./SceneGrid";
import type { BrowseConfig } from "./types";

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

const render = (node: React.ReactNode) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="eng" messages={eng}>
      {node}
    </NextIntlClientProvider>,
  );

const html = (item: BrowseCard) => render(<SceneCard item={item} handlers={handlers} />);

const table = (items: BrowseCard[]) =>
  render(
    <BrowseTable
      items={items}
      config={{ segment: "furniture-sets", columns: [], labels: {}, sorts: [] } as unknown as BrowseConfig}
      handlersFor={() => handlers}
      sort={undefined}
      onSort={quiet}
    />,
  );

const PIECES = card().pieceIds ?? [];
const marked = (count: number) => Object.fromEntries(PIECES.slice(0, count).map((id) => [id, "furniture"]));
const DONE = 'aria-label="Set complete"';

function textLines(markup: string): { phone: string[]; wide: string[] } {
  const meta = markup.split('<p class="entry-card-meta">')[1];
  const lines = [...meta.matchAll(/<span([^>]*)>([^<>]+)/g)];
  const hidden = [...meta.matchAll(/<span class="max-sm:hidden"><span[^>]*>([^<]+)/g)].map((match) => match[1]);
  const wide = lines.map((match) => match[2]);
  return { wide, phone: wide.filter((line) => !hidden.includes(line)) };
}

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

  it("puts the check mark on a card only when every piece is found", () => {
    visitor.signedIn = true;
    visitor.marks = marked(3);
    expect(html(card())).toContain(DONE);
    expect(html(card())).toContain("Found 3 of 3");
    visitor.marks = marked(2);
    expect(html(card())).not.toContain(DONE);
    visitor.marks = { "furniture.9": "furniture" };
    expect(html(card())).not.toContain(DONE);
    visitor.marks = {};
    expect(html(card())).not.toContain(DONE);
  });

  it("never calls a set without pieces complete", () => {
    visitor.signedIn = true;
    visitor.marks = marked(3);
    expect(html(card({ pieceIds: [] }))).not.toContain(DONE);
    expect(html(card({ pieceIds: undefined }))).not.toContain(DONE);
  });

  it("shows a signed-out visitor no check mark, even when the device still holds every mark", () => {
    visitor.marks = marked(3);
    expect(html(card())).not.toContain(DONE);
    expect(table([card()])).not.toContain(DONE);
    expect(render(<SetComplete ids={PIECES} size="sm" />)).toBe("");
  });

  it("keeps one line under the name on phones in every state, so the card does not grow", () => {
    expect(textLines(html(card()))).toEqual({ wide: ["3 pieces"], phone: ["3 pieces"] });
    visitor.signedIn = true;
    expect(textLines(html(card())).phone).toEqual(["3 pieces"]);
    for (const count of [1, 3]) {
      visitor.marks = marked(count);
      const found = `Found ${count} of 3`;
      expect(textLines(html(card()))).toEqual({ wide: ["3 pieces", found], phone: [found] });
    }
  });

  it("lays the check mark over the picture instead of beside it", () => {
    visitor.signedIn = true;
    visitor.marks = marked(3);
    const [picture] = html(card()).split('<div class="entry-card-body">');
    expect(picture).toMatch(/<span data-set-complete[^>]*class="[^"]*\babsolute\b/);
  });
});

describe("furniture set completion outside the cards", () => {
  beforeEach(() => {
    visitor.signedIn = true;
    visitor.marks = marked(3);
  });

  it("checks off only the complete sets in the table, and keeps the cell the same size either way", () => {
    const partial = card({ id: "furniture-set.den", name: "Den", pieceIds: [...PIECES, "furniture.4"] });
    const markup = table([card(), partial]);
    expect(markup.split(DONE)).toHaveLength(2);
    expect(markup.indexOf(DONE)).toBeLessThan(markup.indexOf("Nook"));
    expect(markup.match(/<span class="flex h-11 w-10/g)).toHaveLength(2);
  });

  it("labels the check mark on the set page, and drops it when a piece is missing", () => {
    expect(render(<SetComplete ids={PIECES} size="sm" />)).toContain(DONE);
    visitor.marks = marked(2);
    expect(render(<SetComplete ids={PIECES} size="sm" />)).toBe("");
  });
});
