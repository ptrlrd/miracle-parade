import { describe, expect, it } from "vitest";
import { LOCALES } from "@/i18n/locales";
import nextConfig from "@/next.config";
import { isPrivatePath } from "./private-paths";
import { isPageRoute } from "./route-table";
import { sitemapPaths } from "./sitemap";

describe("private pages", () => {
  it("cover the link page in every language, and nothing else", () => {
    expect(isPrivatePath("/account/hoyolab")).toBe(true);
    expect(isPrivatePath("/account/hoyolab/")).toBe(true);
    for (const locale of LOCALES) expect(isPrivatePath(`/${locale}/account/hoyolab`)).toBe(true);
    for (const path of ["/", "/account", "/jpn/account", "/account/hoyolabs", "/privacy", "/account/hoyolab/more"]) {
      expect(isPrivatePath(path)).toBe(false);
    }
  });

  it("are real pages that stay out of the sitemap", async () => {
    expect(isPageRoute("/account/hoyolab")).toBe(true);
    expect(JSON.stringify(await sitemapPaths())).not.toContain("hoyolab");
  });

  it("are never stored by a cache and never named to the next page", async () => {
    const rules = (await nextConfig.headers?.()) ?? [];
    const stored = rules.filter(({ source }) => source.endsWith("/account/hoyolab"));
    expect(stored.map(({ source }) => source)).toEqual(["/account/hoyolab", "/:locale([a-z]{3})/account/hoyolab"]);
    for (const { headers } of stored) {
      expect(headers).toEqual([
        { key: "Cache-Control", value: "private, no-store" },
        { key: "Referrer-Policy", value: "no-referrer" },
      ]);
    }
  });
});
