import { NextIntlClientProvider } from "next-intl";
import type { ReactElement, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import eng from "@/messages/eng.json";

const mounted = vi.hoisted(() => ({ effects: [] as (() => void)[], ref: null as unknown }));

vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useEffect: (run: () => void) => void mounted.effects.push(run),
  useRef: () => ({ current: mounted.ref }),
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

import { OpenOnHash } from "./entity/OpenOnHash";
import { HashSettle } from "./neighbors/HashSettle";
import { ShopStockBrowser } from "./shops/ShopStockBrowser";
import { JumpSpy } from "./ui/JumpSpy";
import { DetailKeys } from "./vignettes/DetailKeys";

const SECTION = "autumn-fête";
const GOOD = "#autumn-f%C3%AAte";
const BROKEN = ["#%E0%A4%A", "#%", "#autumn-f%C3%A"];

const reached = vi.fn();

class FakeDetails {
  id = SECTION;
  open = false;
  scrollIntoView = reached;
}

class FakeObserver {
  observe() {}
  disconnect() {}
}

function section() {
  return {
    id: SECTION,
    scrollIntoView: reached,
    matches: () => true,
    dataset: {},
    querySelector: () => ({ focus: reached }),
    getBoundingClientRect: () => ({ top: 0, bottom: 0 }),
  };
}

function openAt(hash: string, component: ReactElement, target: object = section()) {
  const nav = {
    addEventListener: () => undefined,
    querySelector: () => null,
    hasAttribute: () => false,
    removeAttribute: () => undefined,
    getBoundingClientRect: () => ({ top: 0 }),
  };
  mounted.ref = { ...nav, closest: () => nav, scrollIntoView: reached };
  const events = { addEventListener: () => undefined, removeEventListener: () => undefined };
  vi.stubGlobal("window", {
    ...events,
    location: { hash, href: `https://example.test/page${hash}` },
    scrollY: 0,
    setInterval: (tick: () => void) => void tick(),
    clearInterval: () => undefined,
  });
  vi.stubGlobal("document", {
    ...events,
    readyState: "complete",
    documentElement: {},
    querySelector: () => null,
    getElementById: (id: string) => (hash !== GOOD || id === SECTION ? target : null),
  });
  vi.stubGlobal("CSS", { escape: (value: string) => value });
  vi.stubGlobal("HTMLDetailsElement", FakeDetails);
  vi.stubGlobal("ResizeObserver", FakeObserver);
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  vi.stubGlobal("requestAnimationFrame", (run: () => void) => run());
  renderToStaticMarkup(
    <NextIntlClientProvider locale="eng" messages={eng} timeZone="UTC">
      {component}
    </NextIntlClientProvider>,
  );
  for (const effect of mounted.effects) effect();
}

const shelf = { id: SECTION, title: "Autumn", count: 0, range: "" };
const cases: [string, () => ReactElement, (() => object)?][] = [
  ["the jump row", () => <JumpSpy ids={[SECTION]} />],
  ["the sections that open from a link", () => <OpenOnHash />, () => new FakeDetails()],
  ["the Neighbor list", () => <HashSettle />],
  ["the shop shelves", () => <ShopStockBrowser items={[]} shelves={[shelf]} currencies={[]} />],
  ["the vignette details", () => <DetailKeys />],
];

describe.each(cases)("%s", (_, component, target) => {
  beforeEach(() => {
    mounted.effects = [];
    reached.mockClear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("goes to the section that the address names", () => {
    openAt(GOOD, component(), target?.());
    expect(reached).toHaveBeenCalled();
  });

  it.each(BROKEN)("stays up and goes nowhere for the broken address %s", (hash) => {
    expect(() => openAt(hash, component(), target?.())).not.toThrow();
    expect(reached).not.toHaveBeenCalled();
  });
});
