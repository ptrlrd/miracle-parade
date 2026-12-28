import { createTranslator } from "next-intl";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import eng from "@/messages/eng.json";

vi.mock("next-intl/server", () => ({
  getLocale: async () => "eng",
  getTranslations: async (namespace?: string) => createTranslator({ locale: "eng", messages: eng, namespace: namespace as never }),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

import { VoyageSteps } from "./VoyageSteps";

describe("how a Starsea Voyage works", () => {
  it("walks through the steps in order and links each to its page", async () => {
    const markup = renderToStaticMarkup(
      <NextIntlClientProvider locale="eng" messages={eng as never}>
        {await VoyageSteps()}
      </NextIntlClientProvider>,
    );
    expect([...markup.matchAll(/href="([^"]*)"/g)].map(([, href]) => href)).toEqual([
      "/guides/star-anchors",
      "/neighbors/elsasani",
      "/starsea",
      "/islets",
      "/tools/neighbor-planner",
    ]);
    expect(markup.match(/<li>/g)).toHaveLength(5);
    expect(markup.replace(/<[^>]*>/g, "")).toContain("Every landing uses 1 Star Anchor.");
  });
});
