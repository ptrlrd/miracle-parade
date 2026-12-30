import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import eng from "@/messages/eng.json";

const world = vi.hoisted(() => ({ locale: "eng" }));
vi.mock("next-intl/server", () => ({
  getLocale: async () => world.locale,
  getTranslations: async () => (key: string) => key,
}));
vi.mock("@/i18n/server-format", () => ({ getSiteFormatter: async () => ({ dateTime: () => "today" }) }));
vi.mock("@/i18n/navigation", () => ({ Link: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));
vi.mock("@/app/components/share/SharePage", () => ({ SharePage: () => null }));
vi.mock("./QaFilter", () => ({ QaFilter: () => null }));

import { WrittenArticle, writtenMetadata } from "./WrittenArticle";

const page = (notes = "") => ({
  id: "guide.sample",
  name: { eng: "Sample" },
  description: { eng: "A sample." },
  notes: { eng: notes },
  createdAt: "2026-12-29",
  updatedAt: "2026-12-29",
  authors: [],
});

const EXISTING = [
  "/guides/wandering-star-locations",
  "/guides/season-of-snowfall",
  "/guides/home-rating",
  "/guides/star-anchors",
  "/redeemable-codes",
  "/wiki/basics/first-day",
];

describe("search engine rules of a written page", () => {
  it("keeps a held guide out of the index", async () => {
    world.locale = "eng";
    const { robots } = await writtenMetadata(page(), "/guides/snowspring-planet", "Guide");
    expect(robots).toEqual({ index: false, follow: true });
  });

  it("adds no robots rule of its own to any other written page", async () => {
    for (const locale of ["eng", "jpn"]) {
      world.locale = locale;
      for (const href of EXISTING) expect(await writtenMetadata(page(), href, "Guide"), href).not.toHaveProperty("robots");
    }
  });
});

describe("a guide with a long run of third-level headings", () => {
  const stars = Array.from({ length: 12 }, (_, at) => `### Star ${at + 1} {#star-${at + 1}}\n\nStep for star ${at + 1}.`);
  const notes = ["## 1. Guicang Grove {#guicang-grove}", ...stars].join("\n\n");
  const html = async (foldQuestions?: boolean) =>
    renderToStaticMarkup(
      <NextIntlClientProvider locale="eng" messages={eng as never} timeZone="UTC">
        {await WrittenArticle({
          page: page(notes),
          href: "/guides/sample",
          trail: [],
          words: { noBody: "", footer: "", edit: "" },
          foldQuestions,
        })}
      </NextIntlClientProvider>,
    );

  it("folds them into drawers by default", async () => {
    world.locale = "eng";
    expect((await html()).match(/<details/g)).toHaveLength(12);
  });

  it("leaves them open with their own anchors when folding is off", async () => {
    world.locale = "eng";
    const open = await html(false);
    expect(open).not.toContain("<details");
    expect(open).not.toContain("{#");
    expect(open).not.toContain("FAQPage");
    expect(open).toContain('<h2 id="guicang-grove">1. Guicang Grove</h2>');
    for (let at = 1; at <= 12; at += 1) {
      expect(open).toContain(`<h3 id="star-${at}">Star ${at}</h3>`);
      expect(open).toContain(`Step for star ${at}.`);
    }
  });
});
