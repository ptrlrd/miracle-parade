import { createTranslator } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Locale } from "@/i18n/locales";

const world = vi.hoisted(() => ({ locale: "eng" as Locale }));

vi.mock("next-intl/server", async () => {
  const { messagesFor } = await import("@/i18n/messages");
  return {
    getLocale: async () => world.locale,
    getTranslations: async () =>
      createTranslator({ locale: world.locale, messages: await messagesFor(world.locale), timeZone: "UTC" }),
  };
});
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
}));

import { ThingsToDo } from "./ThingsToDo";

async function shown() {
  const html = renderToStaticMarkup(await ThingsToDo());
  const links = [...html.matchAll(/<a href="([^"]+)">(.*?)<\/a>/g)].map(([, href, body]) => {
    const [title, line] = [...body.matchAll(/<span class="block[^"]*">([^<]*)<\/span>/g)].map(([, text]) => text);
    return { href, title, line, pictured: body.includes("<svg") };
  });
  return { heading: /<h2[^>]*>([^<]*)</.exec(html)?.[1], links };
}

describe("the home page's things to do", () => {
  beforeEach(() => {
    world.locale = "eng";
  });

  it("links every tool people come back for, each with a picture and a short line", async () => {
    const { heading, links } = await shown();
    expect(heading).toBe("Things to do");
    expect(links.map(({ href, title }) => [href, title])).toEqual([
      ["/minicorner", "MiniCorner"],
      ["/tools/outfit-studio", "My Look"],
      ["/tools/house-planner", "House planner"],
      ["/tools/friend-board", "Yoohoo"],
      ["/minicorner/questions", "Questions"],
      ["/tools/catch-records", "Biggest catches"],
      ["/tools/discord-bot", "Discord bot"],
    ]);
    for (const { line, pictured } of links) {
      expect(pictured).toBe(true);
      expect(line.split(" ").length, line).toBeGreaterThanOrEqual(5);
      expect(line.split(" ").length, line).toBeLessThanOrEqual(8);
    }
  });

  it("keeps a language without the short lines in its own words", async () => {
    world.locale = "fra";
    const { heading, links } = await shown();
    expect(heading).not.toBe("Things to do");
    expect(links.map(({ line }) => line)).not.toContain("Try on any outfit in 3D");
    expect(links).toHaveLength(7);
  });
});
