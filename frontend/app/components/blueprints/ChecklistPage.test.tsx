import type { ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Checklist } from "@/lib/checklists";
import type { PieceFacts } from "@/lib/piece-facts";
import type { IndexEntry } from "@/lib/search-index";
import eng from "@/messages/eng.json";

const state = vi.hoisted(() => ({
  account: "signedOut",
  index: null as unknown,
  lookupFailed: false,
  facts: null as unknown,
  factsFailed: false,
  found: {} as Record<string, string>,
  snapshot: {} as Record<string, unknown>,
}));

vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ push: () => {} }),
  usePathname: () => "/minicorner/checklist",
  Link: ({ href, children, className }: { href: string; children: ReactNode; className?: string }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}));
vi.mock("@/app/components/account/account-store", async (original) => ({
  ...(await original<typeof import("@/app/components/account/account-store")>()),
  useAccount: () => ({ status: state.account }),
}));
vi.mock("./BlueprintParts", async (original) => ({
  ...(await original<typeof import("./BlueprintParts")>()),
  usePieceIndex: () => state.index,
  usePieceLookup: () => ({ index: state.index, failed: state.lookupFailed, retry: () => {} }),
}));
vi.mock("./piece-facts-loader", () => ({
  usePieceFacts: () => ({ facts: state.facts, failed: state.factsFailed, retry: () => {} }),
}));
vi.mock("./checklist-store", async (original) => ({
  ...(await original<typeof import("./checklist-store")>()),
  useChecklists: () => state.snapshot,
}));
vi.mock("@/app/components/found/found-store", async (original) => ({
  ...(await original<typeof import("@/app/components/found/found-store")>()),
  useFoundMap: () => state.found,
}));

import { ChecklistScreen } from "./ChecklistPage";
import { UNREAD_CHECKLISTS, type ChecklistsSnapshot } from "./checklist-store";
import { YourChecklists } from "./YourChecklists";

const ID = "list-0001";
const CHAIR = { ref: "furniture.10", qty: 6, name: "Harvest Chair" };
const CUP = { ref: "furniture.30", qty: 2, name: "Cup" };
const ODD = { ref: "furniture.40", qty: 1, name: "Odd Flowerbox" };

const FACTS: PieceFacts = {
  pieces: {
    [CHAIR.ref]: { craft: { makes: 1, parts: [{ key: "forage.1", qty: 5 }] }, card: "Memo Task Reward" },
    [CUP.ref]: { shops: [{ shop: "Glenn's Goods", href: "/shops/glenns-goods", price: 120, currency: "Dough" }] },
  },
  materials: [{ key: "forage.1", name: "Broken Wood" }],
};

const entry = (piece: { ref: string; name: string }, name = piece.name): [string, IndexEntry] => [
  piece.ref,
  { id: piece.ref, kind: "furniture", slug: piece.ref.replace(".", "-"), name, catalogNo: 1 },
];

function checklist(patch: Partial<Checklist> = {}): Checklist {
  return {
    id: ID,
    title: "Garden",
    code: "ABCD-1234",
    source: { type: "own", id: "" },
    pieces: [CHAIR, CUP, ODD],
    have: {},
    earlier: {},
    createdAt: "",
    updatedAt: "",
    ...patch,
  };
}

const saved = (patch: Partial<ChecklistsSnapshot> = {}): ChecklistsSnapshot => ({
  ...UNREAD_CHECKLISTS,
  ready: true,
  ...patch,
});

function render(node: ReactNode): { html: string; text: string } {
  const html = renderToStaticMarkup(
    <NextIntlClientProvider locale="eng" messages={eng} timeZone="UTC">
      {node}
    </NextIntlClientProvider>,
  );
  const text = html
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");
  return { html, text };
}

function screen(id: string | null, patch: Partial<ChecklistsSnapshot> = {}) {
  const snapshot = saved(patch);
  state.snapshot = snapshot as unknown as Record<string, unknown>;
  return render(<ChecklistScreen id={id} snapshot={snapshot} />);
}

const opened = (patch: Partial<Checklist> = {}, more: Partial<ChecklistsSnapshot> = {}) =>
  screen(ID, { lists: { [ID]: checklist(patch) }, ...more });
const rowOf = (html: string, ref: string) =>
  html.slice(html.indexOf(`data-piece="${ref}"`)).split("</li>")[0];

beforeEach(() => {
  Object.assign(state, {
    account: "signedOut",
    index: new Map([entry(CHAIR), entry(CUP), entry(ODD)]),
    lookupFailed: false,
    facts: FACTS,
    factsFailed: false,
    found: {},
  });
});

describe("making a checklist", () => {
  it("shows only that it is opening before the saved lists are read", () => {
    const { text } = render(<ChecklistScreen id={ID} snapshot={UNREAD_CHECKLISTS} />);
    expect(text).toContain("Opening your checklist");
    expect(text).not.toContain("isn't saved in this browser");
  });

  it("lets a signed-out player add by name and asks for sign-in only to scan", () => {
    const { html, text } = screen(null);
    expect(text).toContain("Sign in to fill the list from a screenshot");
    expect(html).toContain('type="search"');
    expect(html).not.toContain('type="file"');
    expect(text).toContain("Start checking off");
    expect(text).toContain("Saved in this browser only.");
  });

  it("offers the scan when signed in", () => {
    state.account = "signedIn";
    expect(screen(null).html).toContain('type="file"');
  });

  it("shows the pieces of an unfinished draft", () => {
    const { html, text } = screen(null, { draft: { title: "Patio", code: "", pieces: [CHAIR] } });
    expect(text).toContain("Harvest Chair");
    expect(html).toContain('value="Patio"');
  });

  it("stops at twenty and explains why", () => {
    const lists = Object.fromEntries(
      Array.from({ length: 20 }, (_, at) => [`list-${1000 + at}`, checklist({ id: `list-${1000 + at}` })]),
    );
    const { html, text } = screen(null, { lists });
    expect(text).toContain("You have 20 checklists");
    expect(html).not.toContain('type="search"');
  });
});

describe("an open checklist", () => {
  it("shows the sections in order, the materials once, and a total", () => {
    const { html, text } = opened();
    const at = ["Craft", "Materials for what's left", "Buy", "No known source"].map((title) =>
      text.lastIndexOf(` ${title} `),
    );
    expect(at.every((place) => place > 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(text).toContain("0 of 9 pieces");
    expect(rowOf(html, CHAIR.ref)).toContain("Broken Wood ×30");
    expect(text).toContain("Card from: Memo Task Reward");
    expect(text).toContain("Glenn's Goods, 120 Dough each");
    expect(text).toContain("Total: 240 Dough");
    expect(text).toContain("We don't know how to get this one yet.");
    expect(html.match(/data-material=/g)).toHaveLength(1);
  });

  it("gives a piece needed more than once a stepper that reaches none, and full-size buttons", () => {
    const row = (have: Record<string, number>) => rowOf(opened({ have }).html, CHAIR.ref);
    const none = row({});
    expect(none).toMatch(/aria-label="One fewer Harvest Chair"[^>]*aria-disabled="true"/);
    expect(none).not.toMatch(/aria-label="One fewer Harvest Chair"[^>]* disabled=""/);
    expect(none).not.toContain("sm:size-10");
    expect(none).toContain("of 6");
    expect(row({ [CHAIR.ref]: 1 })).not.toMatch(/aria-label="One fewer Harvest Chair"[^>]*aria-disabled="true"/);
    expect(row({ [CHAIR.ref]: 6 })).toMatch(/aria-label="One more Harvest Chair"[^>]*aria-disabled="true"/);
    expect(rowOf(opened().html, ODD.ref)).not.toContain("One more");
  });

  it("moves pieces complete at opening to Got it and says when everything is there", () => {
    const some = opened({ have: { [CUP.ref]: 2 } });
    expect(some.text).toContain("Got it");
    expect(some.text).not.toContain("Total:");
    const all = opened({ have: { [CHAIR.ref]: 6, [CUP.ref]: 2, [ODD.ref]: 1 } });
    expect(all.text).toContain("You have every piece!");
    expect(all.html).not.toContain('id="materials"');
  });

  it("keeps the ticks and the saved names when nothing else loads", () => {
    Object.assign(state, { facts: null, factsFailed: true, index: null, lookupFailed: true });
    const { html, text } = opened();
    expect(text).toContain("We couldn't load how to get these pieces. Your ticks still work.");
    expect(text).toContain("Try again");
    for (const piece of [CHAIR, CUP, ODD]) expect(text).toContain(piece.name);
    expect(html.match(/type="checkbox"/g)).toHaveLength(3);
    expect(text).not.toMatch(/Unknown piece|isn't on the site|We don't know how/);
  });

  it("says when only the names could not be loaded", () => {
    Object.assign(state, { index: null, lookupFailed: true });
    const { text } = opened();
    expect(text).toContain("We couldn't load some piece names");
    expect(text).toContain("Card from: Memo Task Reward");
    expect(text).not.toContain("isn't on the site");
  });

  it("keeps a piece the site no longer shows, under its saved name", () => {
    state.index = new Map([entry(CHAIR), entry(CUP)]);
    const row = rowOf(opened().html, ODD.ref);
    expect(row).toContain("Odd Flowerbox");
    expect(row).toContain("on the site right now");
    expect(row).toContain('type="checkbox"');
  });

  it("hints at a found mark without ticking the piece", () => {
    state.found = { [ODD.ref]: "furniture" };
    const row = rowOf(opened().html, ODD.ref);
    expect(row).toContain("marked this found.");
    expect(row).not.toContain("checked");
  });

  it("warns when the browser does not save", () => {
    const { text } = opened({}, { saving: false });
    expect(text).toContain("This browser is not saving your checklists.");
    expect(text).not.toContain("Saved in this browser only.");
  });
});

describe("a checklist that is not here", () => {
  it("explains an address this browser does not know", () => {
    expect(screen("list-9999").text).toContain("This checklist isn't saved in this browser.");
  });

  it("offers to undo right after removing", () => {
    const { text } = screen(ID, { removed: checklist() });
    expect(text).toContain("Removed Garden.");
    expect(text).toContain("Undo");
    expect(text).not.toContain("isn't saved in this browser");
  });
});

describe("the block in MiniCorner", () => {
  const block = (patch: Partial<ChecklistsSnapshot>) => {
    state.snapshot = saved(patch) as unknown as Record<string, unknown>;
    return render(<YourChecklists />);
  };

  it("invites a player with none to make one", () => {
    const { html, text } = block({});
    expect(text).toContain("Your checklists");
    expect(html).toContain('href="/minicorner/checklist"');
  });

  it("links each list with its progress, newest first, and folds the rest", () => {
    const lists = Object.fromEntries(
      Array.from({ length: 6 }, (_, at) => [
        `list-${1000 + at}`,
        checklist({ id: `list-${1000 + at}`, title: `List ${at}`, updatedAt: `2026-12-2${at}`, have: { [CUP.ref]: 2 } }),
      ]),
    );
    const { html, text } = block({ lists });
    expect(html.match(/\?b=list-\d+/g)).toEqual(["?b=list-1005", "?b=list-1004", "?b=list-1003", "?b=list-1002"]);
    expect(text).toContain("2 of 9 pieces");
    expect(text).toContain("See all 6");
  });
});
