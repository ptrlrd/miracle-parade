import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { neighborEntityId } from "@/lib/dress-characters";
import { DRESS_CHARACTERS } from "@/lib/dress-roster";

const HIDDEN = ["neighbor.1005", "neighbor.1015"];
const hiddenCharacters = DRESS_CHARACTERS.filter((character) => HIDDEN.includes(neighborEntityId(character)));

const state = vi.hoisted(() => ({ neighbors: [] as object[], down: false }));

vi.mock("@/lib/api", () => ({
  listEntities: async (kind: string) => {
    if (kind !== "neighbor") return [];
    if (state.down) throw new Error("Backend GET /api/neighbor answered 503");
    return state.neighbors;
  },
  sectionCounts: async () => ({}),
}));
vi.mock("@/i18n/navigation", () => ({ Link: () => null }));
vi.mock("@/lib/wardrobe", () => ({
  getStudioCatalog: async () => ({ wardrobe: {}, sets: {}, offers: {}, counts: { pieces: 0, sets: 0 } }),
}));
vi.mock("next-intl/server", () => ({
  getLocale: async () => "eng",
  getTranslations: async () => Object.assign((key: string) => key, { rich: (key: string) => key }),
}));
vi.mock("@/app/components/shell/withMessages", () => ({ withMessages: (_names: string[], Page: unknown) => Page }));
vi.mock("@/app/components/studio/Studio", () => ({ Studio: () => null }));
vi.mock("@/app/components/passport/PassportMaker", () => ({
  PassportMaker: () => null,
  PassportMakerWaiting: () => null,
}));
vi.mock("@/app/components/account/AccountPage", () => ({ AccountPage: () => null }));

import StudioPage from "@/app/[locale]/tools/outfit-studio/page";
import PassportPage from "@/app/[locale]/tools/passport/page";
import AccountRoute from "@/app/[locale]/account/page";
import { DressRosterProvider, useDressRoster } from "@/app/components/character/dress-roster-context";
import { DressRoster } from "@/app/components/server/DressRoster";
import { Studio } from "@/app/components/studio/Studio";

type AnyElement = ReactElement<Record<string, unknown>>;

function elementsIn(node: unknown): AnyElement[] {
  if (Array.isArray(node)) return node.flatMap(elementsIn);
  if (!isValidElement(node)) return [];
  const element = node as AnyElement;
  return [element, ...Object.values(element.props).flatMap(elementsIn)];
}

async function render(Page: unknown): Promise<AnyElement[]> {
  const page = Page as (props: object) => ReactNode | Promise<ReactNode>;
  const elements = elementsIn(await page({ searchParams: Promise.resolve({}) }));
  const rosters = await Promise.all(
    elements.filter((element) => element.type === DressRoster).map((element) => DressRoster(element.props as { children: ReactNode })),
  );
  return [...elements, ...elementsIn(rosters)];
}

function handedOver(elements: AnyElement[]): string {
  return JSON.stringify(
    elements.map((element) =>
      Object.fromEntries(Object.entries(element.props).filter(([, value]) => elementsIn(value).length === 0)),
    ),
  );
}

const neighborsWithout = (hidden: readonly string[]) =>
  DRESS_CHARACTERS.filter((character) => !hidden.includes(neighborEntityId(character))).map((character) => ({
    id: neighborEntityId(character),
    kind: "neighbor",
    slug: character.slug,
    name: { eng: `Name of ${character.slug}` },
  }));

const PAGES = [
  { name: "outfit studio", Page: StudioPage, type: Studio, prop: "people" },
  { name: "passport", Page: PassportPage, type: DressRosterProvider, prop: "characters" },
  { name: "account", Page: AccountRoute, type: DressRosterProvider, prop: "characters" },
] as const;

describe.each(PAGES)("what the $name page hands to the browser", ({ Page, type, prop }) => {
  beforeEach(() => {
    state.neighbors = neighborsWithout(HIDDEN);
    state.down = false;
  });

  const offered = (elements: AnyElement[]) =>
    elements.filter((element) => element.type === type).flatMap((element) => element.props[prop] as { slug: string }[]);

  it("has every public character and no trace of a hidden one", async () => {
    const elements = await render(Page);
    expect(offered(elements)).toHaveLength(16);
    const data = handedOver(elements);
    expect(data).toContain("mobai");
    for (const { id, slug } of hiddenCharacters) {
      expect(data).not.toContain(slug);
      expect(data).not.toMatch(new RegExp(`\\b${id}\\b`));
    }
  });

  it("fails when the backend cannot answer, so that no page without characters is kept", async () => {
    state.down = true;
    await expect(render(Page)).rejects.toThrow("answered 503");
    state.down = false;
    expect(offered(await render(Page))).toHaveLength(16);
  });

  it("offers the hidden ones as soon as the backend lists them", async () => {
    state.neighbors = neighborsWithout([]);
    expect(offered(await render(Page)).map((person) => person.slug)).toEqual(
      DRESS_CHARACTERS.map((character) => character.slug),
    );
  });
});

describe("code that asks for the characters on a page without them", () => {
  it("is told nobody is offered, and does not break the page", () => {
    const Probe = () => <p>{useDressRoster().length}</p>;
    expect(renderToStaticMarkup(<Probe />)).toBe("<p>0</p>");
  });
});

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const ENDINGS = ["", ".ts", ".tsx", ".json", "/index.ts", "/index.tsx"];
const IMPORTS = /(?:^|\n)\s*(?:import|export)\s+(?!type\b)(?:[^"';]*?\sfrom\s+)?["']([^"']+)["']|\bimport\(\s*["']([^"']+)["']\s*\)/g;

function sources(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

function resolved(from: string, target: string): string | null {
  if (!/^(@\/|\.)/.test(target)) return null;
  const base = target.startsWith("@/") ? join(root, target.slice(2)) : resolve(dirname(from), target);
  return ENDINGS.map((ending) => base + ending).find((path) => existsSync(path) && statSync(path).isFile()) ?? null;
}

function browserFiles(): Map<string, string> {
  const files = new Map<string, string>();
  const waiting = [...sources(join(root, "app")), ...sources(join(root, "lib"))].filter((path) =>
    /^\s*["']use client["']/.test(readFileSync(path, "utf8")),
  );
  for (let path = waiting.pop(); path; path = waiting.pop()) {
    if (files.has(path)) continue;
    const text = readFileSync(path, "utf8");
    files.set(path, text);
    if (path.endsWith(".json")) continue;
    for (const found of text.matchAll(IMPORTS)) {
      const next = resolved(path, found[1] ?? found[2]);
      if (next) waiting.push(next);
    }
  }
  return files;
}

describe("the code that is bundled for the browser", () => {
  const files = browserFiles();
  const names = [...files.keys()].map((path) => relative(root, path).replaceAll("\\", "/"));

  it("is followed through every import", () => {
    expect(names).toContain("app/components/studio/Studio.tsx");
    expect(names).toContain("lib/dress-characters.ts");
    expect(names).toContain("app/components/tools/PassportPhotoBooth.tsx");
  });

  it("never reaches the full list of characters", () => {
    expect(names).not.toContain("lib/dress-roster.ts");
  });

  it("names no hidden character", () => {
    const hidden = new RegExp(hiddenCharacters.map(({ id, slug }) => `${slug}|neighbor\\.${id}\\b`).join("|"), "i");
    expect(names.filter((_, at) => hidden.test([...files.values()][at]))).toEqual([]);
  });
});

describe("the site's messages", () => {
  it("name no hidden character", () => {
    const hidden = new RegExp(hiddenCharacters.map(({ slug }) => slug).join("|"), "i");
    const folder = join(root, "messages");
    expect(readdirSync(folder).filter((file) => hidden.test(readFileSync(join(folder, file), "utf8")))).toEqual([]);
  });
});
