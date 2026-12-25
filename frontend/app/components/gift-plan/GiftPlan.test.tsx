import type { ComponentProps, ReactNode } from "react";
import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import eng from "@/messages/eng.json";
import type { BrowseConfig, BrowseItem } from "@/app/components/browse/types";
import type { PlanNeighbor } from "@/lib/gift-plan";

const NOW = Date.parse("2026-12-25T18:00:00Z");
const held = vi.hoisted(() => ({
  account: "signedIn",
  found: {} as Record<string, string>,
  daily: { day: "2026-12-25", done: [] as string[], custom: [] as string[] },
  search: "",
}));

vi.mock("react", async (original) => {
  const react = await original<typeof import("react")>();
  return { ...react, useSyncExternalStore: (_: unknown, read: () => unknown) => read() };
});
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useSearchParams: () => new URLSearchParams(held.search),
}));
vi.mock("@/lib/use-url-search", () => ({ useUrlSearch: () => held.search }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, className }: ComponentProps<"a">) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
  useRouter: () => ({ refresh: () => {} }),
}));
vi.mock("@/app/components/account/account-store", async (original) => ({
  ...(await original<typeof import("@/app/components/account/account-store")>()),
  useAccount: () => ({ status: held.account }),
}));
vi.mock("@/app/components/found/found-store", async (original) => ({
  ...(await original<typeof import("@/app/components/found/found-store")>()),
  useFoundMap: () => held.found,
  useFound: (id: string) => ({ found: id in held.found, toggle: () => {} }),
}));
vi.mock("@/app/components/daily/daily-store", async (original) => ({
  ...(await original<typeof import("@/app/components/daily/daily-store")>()),
  useDaily: () => held.daily,
}));
vi.mock("@/app/components/server/server-store", () => ({ useServer: () => "america", useResetHour: () => 11 }));

import { BrowseModeDirectory } from "@/app/components/browse/BrowseModeDirectory";
import { DailyTracker } from "@/app/components/daily/DailyTracker";
import { GIFT_PLAN_MODE } from "@/lib/gift-plan";
import { GiftPlan } from "./GiftPlan";

const person = (slug: string, gifts: string[]): PlanNeighbor => ({
  id: `neighbor.${slug}`,
  slug,
  name: slug.toUpperCase(),
  href: `/neighbors/${slug}`,
  art: { id: slug, kind: "neighbor" },
  loved: gifts.map((name) => ({
    key: name,
    name,
    href: `/furniture/${name}`,
    art: { id: name, kind: "furniture" },
  })),
  liked: [],
  alsoLikes: [],
  disliked: [],
  alsoDislikes: [],
});

const NEIGHBORS = [person("ana", ["Lamp"]), person("nerina", []), person("bo", ["Rug"]), person("cy", ["Vase"])];
const LABELS = {
  tastes: { loves: "Loves", likes: "Likes", dislikes: "Dislikes", furniture: "Furniture", clothing: "Clothing" },
  noGifts: "No gift preferences recorded yet.",
  resetsIn: "Resets in",
  signIn: "Sign in",
};

const markup = (node: ReactNode) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="eng" messages={eng} timeZone="UTC">
      {node}
    </NextIntlClientProvider>,
  );
const words = (html: string) =>
  html
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

const CONFIG: BrowseConfig = {
  segment: "neighbors",
  noun: "neighbors",
  searchPlaceholder: "Search neighbors",
  facets: [],
  primary: [],
  sorts: [{ key: "name", label: "Name", field: "name", dir: "asc" }],
  labels: {},
  layout: "plates",
  plate: [],
  preview: { tags: [], facts: [] },
  columns: [],
};

const items: BrowseItem[] = NEIGHBORS.map(({ id, slug, name, href, art }, at) => ({
  id,
  kind: "neighbor",
  slug,
  href,
  name,
  description: "",
  art,
  catalogNo: at,
  fields: {},
  search: slug,
  facets: {},
  sort: { name },
}));

const directory = () =>
  markup(
    <BrowseModeDirectory
      listing={{ config: CONFIG, total: items.length, counts: {}, cards: [], everything: items }}
      indexUrl="/browse-index/neighbors.eng.json"
      title="Neighbors"
      intro="Everyone."
      showcase={<p>What are you going to do?</p>}
      below={<p>Bond levels</p>}
      mode={{ ...GIFT_PLAN_MODE, panel: <GiftPlan neighbors={NEIGHBORS} labels={LABELS} /> }}
    />,
  );
const cards = (html: string) => [...html.matchAll(/id="gift-([a-z]+)"/g)].map(([, slug]) => slug);
const ticked = (html: string) =>
  [...html.matchAll(/role="checkbox" aria-checked="true" aria-label="([^"]+)"/g)].map(([, name]) => name);

describe("gifting mode on the Neighbors page", () => {
  beforeEach(() => {
    vi.spyOn(Date, "now").mockReturnValue(NOW);
    held.account = "signedIn";
    held.found = {};
    held.daily = { day: "2026-12-25", done: [], custom: [] };
    held.search = "doing=gifting";
  });

  it("replaces the picker and the grid, and leaves the reference sections", () => {
    const text = words(directory());
    expect(text).toContain("Today's gifts");
    expect(text).toContain("Bond levels");
    expect(text).not.toContain("What are you going to do?");
    held.search = "doing=mining";
    const normal = directory();
    expect(cards(normal)).toEqual([]);
    expect(words(normal)).toContain("What are you going to do?");
  });

  it("shows found Neighbors first and counts only them", () => {
    held.found = { "neighbor.cy": "neighbor", "neighbor.nerina": "neighbor" };
    held.daily.done = ["gift:neighbor.ana"];
    const html = directory();
    expect(cards(html)).toEqual(["cy", "nerina", "bo", "ana"]);
    expect(ticked(html)).toEqual(["Gifted ANA today"]);
    expect(words(html)).toContain("0 of 1 gifted today");
    held.search = "found=yes&doing=gifting";
    expect(cards(directory())).toEqual(["cy", "nerina"]);
  });

  it("shows everyone when found=yes has nobody to show, with the note that fits the visitor", () => {
    held.search = "found=yes&doing=gifting";
    expect(cards(directory())).toEqual(["ana", "bo", "cy", "nerina"]);
    expect(words(directory())).toContain("Mark a Neighbor found and they'll move to the top.");
    held.account = "signedOut";
    held.daily.done = ["gift:neighbor.bo"];
    const text = words(directory());
    expect(text).toContain("1 gifted today");
    expect(text).toContain("your ticks stay in this browser");
    expect(text).not.toContain("Mark found");
  });

  it("narrows by the search box and keeps the total", () => {
    held.found = { "neighbor.cy": "neighbor", "neighbor.bo": "neighbor" };
    held.search = "q=bo&doing=gifting";
    expect(cards(directory())).toEqual(["bo"]);
    expect(words(directory())).toContain("0 of 2 gifted today");
    held.search = "q=zzz&doing=gifting";
    expect(words(directory())).toContain("No matches");
  });

  it("gives a Neighbor without gift data a card with no tick", () => {
    held.daily.done = NEIGHBORS.map(({ id }) => `gift:${id}`);
    const html = directory();
    expect(ticked(html)).toHaveLength(3);
    expect(words(html)).toContain("No gift preferences recorded yet.");
    expect(words(html)).toContain("Everyone's gifted for today.");
  });

  it("forgets ticks once the game day is over", () => {
    held.daily.done = ["gift:neighbor.bo"];
    vi.spyOn(Date, "now").mockReturnValue(NOW + 24 * 3_600_000);
    expect(ticked(directory())).toEqual([]);
  });

  it("offers another try when the lists did not load", () => {
    const text = words(markup(<GiftPlan neighbors={null} labels={LABELS} />));
    expect(text).toContain("The gift lists didn't load.");
    expect(text).toContain("Try again");
    expect(text).toContain("Back to all Neighbors");
  });

  it("leaves the daily tracker's count alone", () => {
    held.daily.done = ["water", "gift:neighbor.ana", "gift:neighbor.bo"];
    expect(words(markup(<DailyTracker />))).toContain("1/11");
  });
});
