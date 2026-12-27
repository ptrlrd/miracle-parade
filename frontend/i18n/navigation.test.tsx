import type { ReactElement } from "react";
import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next-intl/navigation", () => ({
  createNavigation: () => ({
    getPathname: ({ href, locale }: { href: string | { pathname: string }; locale: string }) =>
      `${locale === "eng" ? "" : `/${locale}`}${typeof href === "string" ? href : href.pathname}`,
    Link: ({ href }: { href: string | { pathname: string } }) => (
      <a data-client-link href={typeof href === "string" ? href : href.pathname} />
    ),
  }),
}));

import type { Locale } from "./locales";
import { HOYOLAB_PATH } from "@/lib/private-paths";
import { Link } from "./navigation";

function render(node: ReactElement, locale: Locale = "eng"): string {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={{}} timeZone="UTC">
      {node}
    </NextIntlClientProvider>,
  );
}

describe("a link to a private page", () => {
  it.each([HOYOLAB_PATH, `${HOYOLAB_PATH}#top`, `${HOYOLAB_PATH}?from=menu`, { pathname: HOYOLAB_PATH }])(
    "opens %j as a new document",
    (href) => {
      const html = render(<Link href={href} className="link" prefetch replace scroll={false} />);
      expect(html).toContain('<a class="link" href="/account/hoyolab');
      expect(html).not.toContain("data-client-link");
      expect(html).not.toMatch(/prefetch|replace|scroll/);
    },
  );

  it("keeps the language", () => {
    expect(render(<Link href={HOYOLAB_PATH} />, "jpn")).toContain('href="/jpn/account/hoyolab"');
    expect(render(<Link href={HOYOLAB_PATH} locale="fra" />)).toContain('href="/fra/account/hoyolab"');
  });

  it("leaves every other link alone", () => {
    for (const href of ["/", "/account", "/account#settings", "/privacy"]) {
      expect(render(<Link href={href} />)).toContain("data-client-link");
    }
  });
});

describe("analytics", () => {
  afterEach(() => vi.resetModules());

  it("stays out of a tab for good once it has shown the link page", async () => {
    const { keepAnalyticsOut, mayLoadAnalytics } = await import("@/app/components/analytics/AnalyticsTag");
    expect(mayLoadAnalytics("miracleparade.com")).toBe(true);
    expect(mayLoadAnalytics("localhost")).toBe(false);
    keepAnalyticsOut();
    expect(mayLoadAnalytics("miracleparade.com")).toBe(false);
  });
});
