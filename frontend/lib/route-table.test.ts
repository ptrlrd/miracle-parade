import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PAGE_ROUTES, isPageRoute } from "./route-table";

function pagesUnder(dir: string, prefix: string): string[] {
  const found: string[] = [];
  const names = readdirSync(dir);
  if (names.some((name) => name === "page.tsx" || name === "route.ts")) found.push(prefix || "/");
  for (const name of names) {
    const path = join(dir, name);
    if (statSync(path).isDirectory() && name !== "[...rest]" && name !== "not-found" && name !== "unavailable") found.push(...pagesUnder(path, `${prefix}/${name}`));
  }
  return found;
}

describe("page route table", () => {
  it("lists exactly the pages that exist under the locale folder", () => {
    expect([...PAGE_ROUTES].sort()).toEqual(pagesUnder(join(process.cwd(), "app", "[locale]"), "").sort());
  });

  it("keeps the list sorted and free of duplicates", () => {
    expect([...PAGE_ROUTES]).toEqual([...new Set(PAGE_ROUTES)].sort());
  });

  it("knows real pages and refuses made-up ones", () => {
    for (const path of ["/", "/furniture", "/furniture/simple-brazier-stand", "/tools/gifts", "/wiki/tips/fishing", "/recipes/by-chef-level", "/guides/"]) {
      expect(isPageRoute(path)).toBe(true);
    }
    for (const path of ["/help", "/zzz", "/tools/zzz", "/furniture/a/b", "/about/team"]) {
      expect(isPageRoute(path)).toBe(false);
    }
  });
});
