import type { ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import eng from "@/messages/eng.json";
import type { FoundMap } from "@/app/components/found/found-store";
import type { Islet, IsletType } from "@/types/game-data";

type ButtonProps = { "aria-label"?: string; onClick?: () => void };

const page = vi.hoisted(() => ({
  status: "signedIn",
  search: "",
  marks: {} as Record<string, string>,
  saved: [] as string[],
  prompts: 0,
  buttons: [] as ButtonProps[],
}));

vi.mock("react/jsx-dev-runtime", async (original) => {
  const runtime = await original<{ jsxDEV: (...args: unknown[]) => unknown }>();
  return {
    ...runtime,
    jsxDEV: (type: unknown, props: ButtonProps, ...rest: unknown[]) => {
      if (type === "button") page.buttons.push(props);
      return runtime.jsxDEV(type, props, ...rest);
    },
  };
});

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...rest }: { href: string; children: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
  usePathname: () => "/islets",
  useRouter: () => ({}),
}));

vi.mock("@/lib/use-url-search", () => ({ useUrlSearch: () => page.search }));

vi.mock("@/app/components/account/account-store", async (original) => ({
  ...(await original<typeof import("@/app/components/account/account-store")>()),
  useAccount: () => ({ status: page.status, me: { user: { id: "user-1" } } }),
}));

vi.mock("@/app/components/found/found-store", async (original) => {
  const store = await original<typeof import("@/app/components/found/found-store")>();
  return {
    ...store,
    useFoundReady: () => true,
    useFoundMap: () => page.marks as FoundMap,
    useFound: (id: string) => ({ found: id in page.marks, toggle: () => void page.saved.push(id) }),
  };
});

import { CollectionList, collectedIds } from "@/app/components/account/CollectionList";
import { CollectionProgress } from "@/app/components/account/CollectionProgress";
import { IsletChestToggles } from "@/app/components/found";
import { buildBrowseData, DIRECTORIES } from "@/lib/browse-config";
import { firstListing } from "@/lib/browse-listing";
import type { DataTable } from "@/lib/data-tables";
import { isletZones } from "@/lib/islets";
import { BrowseDirectory } from "./BrowseDirectory";

function islet(slug: string, section: string, type: IsletType = "ore"): Islet {
  return {
    id: `islet.${slug}`,
    slug,
    kind: "islet",
    catalogNo: 0,
    name: { eng: slug },
    description: { eng: "" },
    visibility: "public",
    type,
    zone: { table: "islets", section },
    unlock: { value: null },
    creatures: [],
    specialties: [],
  };
}

const ZONES = ["h84", "t31", "encounters"];
const TABLE = {
  sections: ZONES.map((id) => ({ id, title: { eng: `Zone ${id}` }, columns: [], rows: [] })),
} as unknown as DataTable;
const ISLETS = [
  ...["ash", "bay", "cove", "dune", "elm"].map((slug) => islet(slug, "h84")),
  ...["fen", "glen", "hill"].map((slug) => islet(slug, "t31", "specialty")),
  islet("lodge", "encounters", "encounter"),
];
const TRACKED = ISLETS.slice(0, 8).map(({ id }) => id);

const wrap = (node: ReactNode) => {
  page.buttons = [];
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="eng" messages={eng} timeZone="UTC">
      {node}
    </NextIntlClientProvider>,
  );
};

const data = buildBrowseData(DIRECTORIES.islets, ISLETS, {
  locale: "eng",
  t: (key) => key,
  get: () => undefined,
  all: [],
  isletZones: isletZones(TABLE),
});

const list = (search = "") => {
  page.search = search;
  return wrap(<BrowseDirectory listing={firstListing(data, "en")} indexUrl="/none" title="Islets" intro="" />);
};

const keys = (id: string) => [`${id}:chest`, `${id}:rare-chest`];
const mark = (...ids: string[]) => {
  page.marks = Object.fromEntries(ids.map((id) => [id, "islet"]));
};
const shown = (html: string) => [...html.matchAll(/href="\/islets\/([a-z]+)"/g)].map((match) => match[1]);
const zones = (html: string) =>
  [...html.matchAll(/>(Zone \w+)\u00a0<span[^>]*>(\d+)</g)].map((match) => [match[1], Number(match[2])]);
const button = (html: string, label: string) => html.match(new RegExp(`<button[^>]*aria-label="${label}"[^>]*>`))?.[0] ?? "";

beforeEach(() => {
  Object.assign(page, { status: "signedIn", search: "", marks: {}, saved: [], prompts: 0, buttons: [] });
  vi.stubGlobal("window", {
    localStorage: { getItem: () => null },
    dispatchEvent: () => {
      page.prompts += 1;
      return true;
    },
  });
});

describe("chest ticks on an islet", () => {
  const ticks = () => wrap(<IsletChestToggles isletId="islet.dune" name="Dune" variant="pill" />);
  const tap = (label: string) => page.buttons.find((props) => props["aria-label"] === label)?.onClick?.();

  it("keeps the same name in both states and says which one is on", () => {
    mark("islet.dune:rare-chest");
    const html = ticks();
    expect(button(html, "Chest opened on Dune")).toContain('aria-pressed="false"');
    expect(button(html, "Rare chest opened on Dune")).toContain('aria-pressed="true"');
    expect(html).not.toContain("aria-haspopup");
    mark("islet.dune:chest");
    expect(button(ticks(), "Rare chest opened on Dune")).toContain('aria-pressed="false"');
  });

  it("records the tapped chest for a signed-in player", () => {
    ticks();
    tap("Rare chest opened on Dune");
    tap("Chest opened on Dune");
    expect(page.saved).toEqual(["islet.dune:rare-chest", "islet.dune:chest"]);
    expect(page.prompts).toBe(0);
  });

  it("records nothing when signed out and asks to sign in instead", () => {
    page.status = "signedOut";
    expect(button(ticks(), "Chest opened on Dune")).toContain('aria-haspopup="dialog"');
    tap("Chest opened on Dune");
    expect(page.saved).toEqual([]);
    expect(page.prompts).toBe(1);
  });
});

describe("islet list with chest ticks", () => {
  it.each(["", "view=list"])("ticks every islet but the encounter ones, after the islet's own link (%s)", (view) => {
    const html = list(view);
    expect(html.match(/data-chest="chest"/g)).toHaveLength(TRACKED.length);
    expect(html.match(/data-chest="rare-chest"/g)).toHaveLength(TRACKED.length);
    expect(html).not.toContain("on lodge");
    expect(html).not.toContain("Mark ash as found");
  });

  it("puts the name, the chest and the rare chest in that tab order on a card", () => {
    const html = list();
    const at = ['href="/islets/ash"', "Chest opened on ash", "Rare chest opened on ash", 'href="/islets/bay"'];
    const places = at.map((part) => html.indexOf(part));
    expect(places).toEqual([...places].sort((a, b) => a - b));
    expect(places[0]).toBeGreaterThan(0);
  });

  it("counts both chests out of the islets listed", () => {
    mark(...keys(TRACKED[0]), `${TRACKED[1]}:chest`);
    const html = list();
    expect(html).toContain("1 of 8 rare chests opened");
    expect(html).toContain("2 of 8 chests opened");
    expect(html).toContain("Show what&#x27;s left");
  });

  it("shows a dash for the counts while sign-in loads, and no row to signed-out visitors", () => {
    page.status = "loading";
    expect(list()).toContain("– of 8 rare chests opened");
    page.status = "signedOut";
    expect(list()).not.toContain("chests opened");
    expect(list("found=no")).toContain("0 of 8 rare chests opened");
  });

  it("shows only islets with a chest left, with matching zone counts and no encounter islets", () => {
    mark(...keys(TRACKED[0]), `${TRACKED[1]}:chest`);
    const html = list("found=no");
    expect(shown(html)).toEqual(["bay", "cove", "dune", "elm", "fen", "glen", "hill"]);
    expect(zones(html)).toEqual([["Zone h84", 4], ["Zone t31", 3]]);
    expect(shown(list("found=no&type=specialty"))).toEqual(["fen", "glen", "hill"]);
    expect(shown(list("found=no&q=dune"))).toEqual(["dune"]);
  });

  it("keeps the general found filter off the page and ignores its other values", () => {
    const html = list("found=no");
    expect(html).not.toContain("Not found");
    expect(html).toContain("Clear all");
    expect(shown(list("found=yes"))).toHaveLength(ISLETS.length);
    expect(list("found=no")).toMatch(/aria-pressed="true"[^>]*>Show what/);
    expect(list("found=yes")).toMatch(/aria-pressed="false"[^>]*>Show what/);
  });

  it("celebrates when every chest is open", () => {
    mark(...TRACKED.flatMap(keys));
    expect(list()).toContain("All 8 rare chests opened!");
    expect(list()).toContain("All 8 chests opened!");
    const html = list("found=no");
    expect(html).toContain("You&#x27;ve opened every chest.");
    expect(html).toContain("Show all islets");
    expect(html).not.toContain(eng.browse.emptyTitle);
    const searched = list("found=no&q=dune");
    expect(searched).toContain(eng.browse.emptyTitle);
    expect(searched).not.toContain("Show all islets");
  });
});

describe("account progress", () => {
  const totals = { neighbors: 4, gallery: 10 };
  const progress = () => [wrap(<CollectionProgress totals={totals} />), wrap(<CollectionList totals={totals} />)];

  it("does not change when chests are ticked", () => {
    page.marks = { "neighbor.mochi": "neighbor", "critter.koi": "critter" };
    const before = progress();
    page.marks = { ...page.marks, "islet.ash:chest": "islet", "islet.ash:rare-chest": "islet" };
    expect(progress()).toEqual(before);
  });

  it("asks only for entries it lists", () => {
    const found = { "neighbor.mochi": "neighbor", "islet.ash:chest": "islet", "critter.koi": "critter" } as const;
    expect(collectedIds(found)).toEqual(["critter.koi", "neighbor.mochi"]);
  });
});
