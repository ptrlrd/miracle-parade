import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import eng from "@/messages/eng.json";
import { chartAnchor } from "@/lib/flower-chart";

vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useEffect: (run: () => void) => run(),
}));

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a>,
}));

import { FlowerChart } from "./FlowerChart";

function openedAt(hash: string) {
  const scrollIntoView = vi.fn();
  const getElementById = vi.fn(() => ({ scrollIntoView }));
  vi.stubGlobal("window", { location: { hash } });
  vi.stubGlobal("document", { getElementById });
  const html = renderToStaticMarkup(
    <NextIntlClientProvider locale="eng" messages={eng}>
      <FlowerChart species={[]} />
    </NextIntlClientProvider>,
  );
  return { html, getElementById, scrollIntoView };
}

describe("the flower chart opened from a link", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("scrolls to the flower that the link names", () => {
    const { getElementById, scrollIntoView } = openedAt(`#${chartAnchor("moon rose")}`);
    expect(getElementById).toHaveBeenCalledWith("flower-chart-moon-rose");
    expect(scrollIntoView).toHaveBeenCalledOnce();
  });

  it.each(["#%E0%A4%A", "#flower-chart-%", "#%"])("still draws the chart for the broken link %s", (hash) => {
    const { html, scrollIntoView } = openedAt(hash);
    expect(html).toContain("<table");
    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});
