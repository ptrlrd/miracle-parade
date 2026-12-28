import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { forwardScript, forwardedLandings, forwardedSections } from "@/lib/fragment-forward";
import { RETIRED_SECTIONS, RETIRED_TABLES, retiredHref, retiredRedirect } from "@/lib/retired-tables";

function run(landing: string, hash: string, existing: string[] = []): { to: string | null } {
  let to: string | null = null;
  const location = {
    hash,
    pathname: landing,
    replace: (target: string) => {
      to = target;
    },
  };
  const document = {
    readyState: "complete",
    getElementById: (id: string) => (existing.includes(id) ? {} : null),
    addEventListener: () => undefined,
  };
  new Function("location", "document", "decodeURIComponent", forwardScript(landing))(location, document, decodeURIComponent);
  return { to };
}

describe("forwarding old fragments", () => {
  it("lists every moved section of a landing page and nothing from the same page", () => {
    const shops = forwardedSections("/shops");
    expect(shops["glenn-offers"]).toBe("/shops/glenns-goods#glenn-offers");
    expect(Object.values(shops).every((href) => !href.startsWith("/shops#"))).toBe(true);
    expect(forwardedSections("/currencies").exchange).toBe("/currencies/lucasprout#currency-exchange");
    expect(forwardedSections("/recipes")).toEqual({});
    expect(forwardedSections("/minicorner")["archiboo-status"]).toBe("/currencies#archiboos");
    expect(retiredRedirect("ranks-and-collectibles")).toBe("/minicorner");
    expect(retiredRedirect("cooking")).toBe("/recipes");
    expect(retiredRedirect("weather")).toBe("/guides/weather-and-snow#weather-data");
  });

  it("follows the map: every section whose table lands elsewhere appears under its landing page", () => {
    for (const [at, home] of Object.entries(RETIRED_SECTIONS)) {
      const [table, section] = at.split("/");
      const landed = RETIRED_TABLES[table];
      const forwarded = forwardedSections(landed.path)[section];
      if (home.path !== landed.path) expect(forwarded).toBe(retiredHref(home));
      else expect(forwarded).toBeUndefined();
    }
  });

  it("sends a visitor with an old fragment to the new page and leaves other fragments alone", () => {
    expect(run("/shops", "#glenn-offers").to).toBe("/shops/glenns-goods#glenn-offers");
    expect(run("/shops", "#something-else").to).toBeNull();
    expect(run("/shops", "").to).toBeNull();
    for (const hash of ["#%E0%A4%A", "#%", "#glenn-offers%"]) expect(run("/shops", hash).to).toBeNull();
    expect(run("/shops", "#glenn-offers", ["glenn-offers"]).to).toBeNull();
  });

  it("keeps a language prefix", () => {
    let to = "";
    const script = forwardScript("/shops");
    new Function("location", "document", "decodeURIComponent", script)(
      { hash: "#wardrobe", pathname: "/jpn/shops", replace: (target: string) => (to = target) },
      { readyState: "complete", getElementById: () => null, addEventListener: () => undefined },
      decodeURIComponent,
    );
    expect(to).toBe("/jpn/shops/neighbor-wardrobe#wardrobe");
  });

  it("is mounted on every landing page that has sections elsewhere", () => {
    const landings = forwardedLandings();
    expect(landings).toEqual(expect.arrayContaining(["/shops", "/currencies"]));
    for (const landing of landings) {
      const page = readFileSync(join(process.cwd(), "app", "[locale]", landing, "page.tsx"), "utf8");
      expect(page).toContain(`landing="${landing}"`);
    }
  });
});
