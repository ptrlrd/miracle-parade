import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import eng from "@/messages/eng.json";
import jpn from "@/messages/jpn.json";
import { NAV_SECTIONS } from "@/lib/entity-links";
import { STATIC_PATHS } from "@/lib/sitemap";
import { toolLink, TOOL_LINKS } from "@/lib/tool-links";
import {
  findSystem,
  inListedOrder,
  loadedOrNone,
  sectionLink,
  systemPaths,
  SYSTEMS,
  systemsForTable,
} from "./systems";

const PAGES = join(__dirname, "..", "app", "[locale]");

function hasPage(href: string): boolean {
  return existsSync(join(PAGES, ...href.split("/").filter(Boolean), "page.tsx"));
}

describe("systems config", () => {
  it("has unique slugs that are safe in a URL", () => {
    const slugs = SYSTEMS.map((system) => system.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) expect(slug).toMatch(/^[a-z][a-z-]*[a-z]$/);
  });

  it("lists no table, guide, tool or section twice within a system", () => {
    for (const system of SYSTEMS) {
      for (const list of [system.tables, system.guides, system.tools, system.sections]) {
        expect(new Set<string>(list).size).toBe(list.length);
      }
    }
  });

  it("gives every system something to link to", () => {
    for (const system of SYSTEMS) {
      const links =
        system.tables.length + system.guides.length + system.tools.length + system.sections.length;
      expect(links).toBeGreaterThan(0);
    }
  });

  it("points every tool at a page on disk and a tool card", () => {
    for (const system of SYSTEMS) {
      for (const href of system.tools) {
        expect(hasPage(href), href).toBe(true);
        expect(toolLink(href)?.href).toBe(href);
      }
    }
  });

  it("has a page on disk for every tool card", () => {
    for (const tool of TOOL_LINKS) {
      const [first, second] = tool.href.split("/").filter(Boolean);
      expect(hasPage(first === "guides" ? `/guides/[slug]` : tool.href), `${first}/${second}`).toBe(
        true,
      );
    }
  });

  it("has an English name, blurb and explanation for every system and no stray ones", () => {
    expect(Object.keys(eng.systems.items)).toEqual(SYSTEMS.map((system) => system.slug));
    for (const system of SYSTEMS) {
      const text = eng.systems.items[system.slug];
      expect(text.name.trim()).not.toBe("");
      expect(text.blurb.trim()).not.toBe("");
      expect(text.body.split(". ").length).toBeGreaterThanOrEqual(2);
    }
  });

  it("has a Japanese explanation for every system", () => {
    for (const system of SYSTEMS) {
      expect(jpn.systems.items[system.slug].body.trim()).not.toBe("");
    }
  });

  it("has a tool card title for every tool a system lists", () => {
    for (const system of SYSTEMS) {
      for (const href of system.tools) {
        const key = toolLink(href)!.key;
        expect(eng.toolsPage.items[key].title.trim()).not.toBe("");
      }
    }
  });
});

describe("system lookups", () => {
  it("finds a system by slug and nothing for an unknown one", () => {
    expect(findSystem("farming")?.slug).toBe("farming");
    expect(findSystem("Farming")).toBeUndefined();
    expect(findSystem("")).toBeUndefined();
  });

  it("names every system that lists a table", () => {
    expect(systemsForTable("neighbor-keepsakes").map((system) => system.slug)).toEqual([
      "neighbors",
      "archiboos",
    ]);
    expect(systemsForTable("cooking").map((system) => system.slug)).toEqual(["cooking"]);
    expect(systemsForTable("icons")).toEqual([]);
  });

  it("puts the hub and every system page in the sitemap", () => {
    expect(systemPaths()).toHaveLength(SYSTEMS.length + 1);
    expect(systemPaths()[0]).toBe("/systems");
    for (const path of systemPaths()) expect(STATIC_PATHS).toContain(path);
  });

  it("keeps the listed order and leaves out what did not load", () => {
    const loaded = [{ key: "c" }, { key: "a" }, { key: "x" }];
    expect(inListedOrder(["a", "b", "c"], loaded, (item) => item.key)).toEqual([
      { key: "a" },
      { key: "c" },
    ]);
    expect(inListedOrder(["a"], [], (item: { key: string }) => item.key)).toEqual([]);
  });

  it("turns a failed load into an empty list", async () => {
    expect(await loadedOrNone(async () => [1, 2])).toEqual([1, 2]);
    expect(
      await loadedOrNone<number>(async () => {
        throw new Error("backend unreachable");
      }),
    ).toEqual([]);
  });
});

describe("section links", () => {
  it("labels a section with its own title and the icon of its navigation entry", () => {
    expect(sectionLink("/omnidex")).toEqual({
      href: "/omnidex",
      icon: "omnidex",
      titleKey: "nav.omnidex",
    });
    expect(sectionLink("/islets")).toMatchObject({ icon: "islets", titleKey: "nav.islets" });
    expect(sectionLink("/currencies")).toMatchObject({ icon: "currencies", titleKey: "nav.currencies" });
    expect(sectionLink("/outfit-sets")).toMatchObject({
      icon: "outfit-sets",
      titleKey: "nav.outfit-sets",
    });
    expect(sectionLink("/event-center")).toEqual({
      href: "/event-center",
      icon: "calendar",
      titleKey: "nav.calendar",
    });
  });

  it("reads the entry out of a link to one page", () => {
    expect(sectionLink("/currencies/white-archiboo").entity).toEqual({
      kind: "currency",
      slug: "white-archiboo",
    });
    expect(sectionLink("/shops/galactic-bazaar-prize-kiosk").entity).toEqual({
      kind: "shop",
      slug: "galactic-bazaar-prize-kiosk",
    });
    expect(sectionLink("/shops").entity).toBeUndefined();
  });

  it("resolves an icon for every section a system lists", () => {
    const navKeys: string[] = NAV_SECTIONS.map((item) => item.key);
    for (const system of SYSTEMS) {
      for (const href of system.sections) {
        expect(navKeys, href).toContain(sectionLink(href).icon);
      }
    }
  });
});
