import { createTranslator } from "next-intl";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeAll, describe, expect, it, vi } from "vitest";
import eng from "@/messages/eng.json";

vi.mock("next-intl/server", () => ({
  getLocale: async () => "fra",
  getTranslations: async (namespace?: string) =>
    createTranslator({
      locale: "eng",
      messages: eng,
      namespace: namespace as never,
      onError: (error) => {
        throw error;
      },
    }),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => <a data-routed href={href}>{children}</a>,
  getPathname: ({ href, locale }: { href: string; locale: string }) => `/${locale}${href}`,
}));
vi.mock("@/app/components/server/PageData", () => ({ PageData: () => null }));
vi.mock("@/app/components/share/SharePage", () => ({ SharePage: () => null }));
vi.mock("@/app/components/shell/PageBand", () => ({
  PageBand: ({ children }: { children: ReactNode }) => <header>{children}</header>,
  PageBody: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}));
vi.mock("@/app/components/ui", () => ({
  CopyText: ({ text }: { text: string }) => <code>{text}</code>,
  LeafHeading: ({ title }: { title: string }) => <h2>{title}</h2>,
  buttonClasses: () => "",
}));

import DiscordBotPage from "./page";

const PLAYER_COMMANDS = [
  "/hoyolab link", "/hoyolab status", "/hoyolab checkin", "/hoyolab redeem", "/hoyolab auto", "/hoyolab notify",
  "/hoyolab unlink", "/ask", "/lookup", "/neighbor", "/creature", "/item", "/furniture", "/clothing", "/recipe",
  "/guide", "/currency", "/market crops", "/market browse", "/market list", "/market scan", "/market alert add",
  "/market alert list", "/market alert remove", "/collection", "/catchnow", "/birthdays", "/codes", "/reset", "/news",
  "/help", "/newschannel", "/profile view", "/profile edit", "/profile uid", "/profile share", "/remind view",
  "/remind on", "/remind off", "/remind me", "/reminders", "/remind_cancel", "/blueprint search", "/blueprint show",
];

describe("the Discord bot page", () => {
  let html = "";

  beforeAll(async () => {
    html = renderToStaticMarkup(await DiscordBotPage());
  });

  it("lists every player command once, each with its own description", () => {
    const listed = [...html.matchAll(/<code>(.*?)<\/code>/g)].map(([, text]) => text);
    expect([...listed].sort()).toEqual([...PLAYER_COMMANDS].sort());
    const described = [...html.matchAll(/<dd[^>]*>(.*?)<\/dd>/g)].map(([, text]) => text);
    expect(new Set(described).size).toBe(PLAYER_COMMANDS.length);
    expect(Object.keys(eng.discordBot.commands)).toHaveLength(PLAYER_COMMANDS.length);
  });

  it("starts with what a player gets, check-in and codes first", () => {
    const [first] = html.split("</section>");
    expect(first).toContain(eng.discordBot.benefitsTitle);
    expect(first.match(/<li>(.*?)<\/li>/g)?.slice(0, 2).join()).toMatch(/check-in.*codes/);
  });

  it("opens the HoYoLAB page as a new document in the reader's language", () => {
    expect(html).toContain('<a href="/fra/account/hoyolab"');
    expect(html).toContain('href="/privacy#hoyolab"');
  });

  it("credits and links the scanning partner", () => {
    expect(html).toMatch(/Our partner <a href="https:\/\/glennsgoods\.com"[^>]*>Glenn&#x27;s Goods<\/a> does the scanning/);
  });
});
