import { globSync, readFileSync } from "node:fs";
import { Suspense, use, type ComponentType, type ReactNode } from "react";
import { prerenderToNodeStream } from "react-dom/static";
import { describe, expect, it, vi } from "vitest";
import { ContentBoundary } from "./ContentBoundary";

vi.setConfig({ testTimeout: 60_000 });

const ROWS = Array.from({ length: 900 }, (_, at) => `Recipe number ${at}`);

type Boundary = ComponentType<{ fallback: ReactNode; children: ReactNode }>;

function Rows({ rows }: { rows: Promise<string[]> }) {
  return (
    <ul>
      {use(rows).map((row) => (
        <li key={row}>{row}</li>
      ))}
    </ul>
  );
}

async function pageHtml(Outer: Boundary, Inner: Boundary): Promise<string> {
  const rows = new Promise<string[]>((resolve) => setTimeout(() => resolve(ROWS), 5));
  const { prelude } = await prerenderToNodeStream(
    <html>
      <body>
        <main>
          <Outer fallback={<p>Outer skeleton</p>}>
            <h1>Recipes</h1>
            <Inner fallback={<p>Inner skeleton</p>}>
              <Rows rows={rows} />
            </Inner>
          </Outer>
        </main>
        <footer>Footer</footer>
      </body>
    </html>,
  );
  let html = "";
  for await (const chunk of prelude) html += chunk;
  return html;
}

function seenWithoutScript(html: string) {
  const main = html.split("</main>")[0];
  return {
    heading: main.includes("<h1>Recipes</h1>"),
    rows: main.includes(ROWS[ROWS.length - 1]),
    skeleton: main.includes("skeleton"),
    heldBack: /<div hidden[^>]* id="S:/.test(html),
  };
}

const files = (pattern: string) => globSync(pattern).map((file) => file.replaceAll("\\", "/"));
const source = (file: string) => readFileSync(file, "utf8");
const mentions = (text: string, word: string) => text.match(new RegExp(`\\b${word}\\b`, "g"))?.length ?? 0;

const siteFiles = files("{app,i18n,lib}/**/*.{js,jsx,ts,tsx}").filter((file) => !/\.test\.tsx?$/.test(file));

const PLAIN_SUSPENSE_WITH_CONTENT_IN_THE_FALLBACK = {
  "app/[locale]/dailies/page.tsx": 1,
  "app/components/account/AccountButton.tsx": 1,
  "app/components/blueprints/BlueprintForm.tsx": 1,
  "app/components/blueprints/BlueprintGallery.tsx": 1,
  "app/components/blueprints/OutfitForm.tsx": 1,
  "app/components/neighbors/NeighborPlannerPanel.tsx": 1,
  "app/components/shell/BottomNav.tsx": 1,
  "app/components/shell/HeaderNav.tsx": 1,
  "app/components/shell/LocaleSwitcher.tsx": 1,
  "app/components/shell/MoreMenu.tsx": 1,
  "app/components/tools/NeighborPlanner.tsx": 1,
};

const PLAIN_SUSPENSE_BESIDE_THE_CONTENT = {
  "app/[locale]/gallery/page.tsx": 1,
  "app/[locale]/layout.tsx": 2,
  "app/[locale]/not-found/similar/page.tsx": 1,
  "app/[locale]/tools/outfit-studio/page.tsx": 1,
  "app/[locale]/tools/passport/page.tsx": 1,
  "app/components/shell/AppShell.tsx": 1,
  "app/components/shell/Header.tsx": 1,
};

const PLAIN_SUSPENSE_AROUND_SCRIPT_OR_REQUEST_TOOLS = {
  "app/[locale]/contribute/edit/page.tsx": 1,
  "app/[locale]/contribute/guide/page.tsx": 1,
  "app/[locale]/contribute/history/page.tsx": 1,
  "app/[locale]/contribute/mine/page.tsx": 1,
  "app/[locale]/contribute/new/page.tsx": 1,
  "app/[locale]/contribute/page.tsx": 1,
  "app/[locale]/contribute/review/page.tsx": 1,
  "app/[locale]/search/page.tsx": 1,
  "app/components/blueprints/ChecklistPage.tsx": 1,
  "app/components/studio/Studio.tsx": 1,
};

const LOADED_BY_SCRIPT = {
  "app/components/islet-map/MarkSpotsEntry.tsx": 1,
  "app/components/passport/AnonymousMaker.tsx": 1,
  "app/components/passport/PortraitOffer.tsx": 1,
  "app/components/profile/ProfileCharacter.tsx": 1,
  "app/components/studio/PassportPortraitAction.tsx": 1,
  "app/components/studio/StudioApp.tsx": 2,
  "app/components/tools/PassportPhoto.tsx": 1,
};

function suspenseMentions(blocks: Record<string, number>): Record<string, number> {
  return Object.fromEntries(Object.entries(blocks).map(([file, count]) => [file, 1 + 2 * count]));
}

function found(count: (text: string) => number): Record<string, number> {
  return Object.fromEntries(siteFiles.map((file) => [file, count(source(file))] as const).filter(([, total]) => total > 0));
}

function scriptLoadedParts(text: string): number {
  const [statement, name] = /import (\w+) from "next\/dynamic";/.exec(text) ?? [];
  return statement && name ? mentions(text.replace(statement, ""), name) : mentions(text, "next/dynamic");
}

const SEARCH_READERS_HELD_BY = {
  "app/components/browse/BrowseModeDirectory.tsx": ["app/[locale]/neighbors/page.tsx", "await searchParams;"],
  "app/components/contribute/Revisions.tsx": ["app/[locale]/contribute/history/page.tsx", "<Suspense"],
  "app/components/planet/MyPlanetNote.tsx": ["app/[locale]/gallery/page.tsx", "<Suspense"],
  "app/components/studio/StudioApp.tsx": ["app/components/studio/Studio.tsx", "<Suspense"],
};

describe("page content without JavaScript", () => {
  it("is held back in a hidden block by a plain Suspense once the page is large", async () => {
    expect(seenWithoutScript(await pageHtml(Suspense, Suspense))).toEqual({
      heading: true,
      rows: false,
      skeleton: true,
      heldBack: true,
    });
  });

  it("stays in place inside a content boundary, at any depth", async () => {
    expect(seenWithoutScript(await pageHtml(ContentBoundary, ContentBoundary))).toEqual({
      heading: true,
      rows: true,
      skeleton: false,
      heldBack: false,
    });
  });

  it("is not wrapped by a loading file", () => {
    expect(files("app/**/loading.{js,jsx,ts,tsx}")).toEqual([]);
  });

  it("only meets the plain Suspense blocks checked to leave the content visible", () => {
    expect(found((text) => mentions(text, "Suspense"))).toEqual(
      suspenseMentions({
        ...PLAIN_SUSPENSE_WITH_CONTENT_IN_THE_FALLBACK,
        ...PLAIN_SUSPENSE_BESIDE_THE_CONTENT,
        ...PLAIN_SUSPENSE_AROUND_SCRIPT_OR_REQUEST_TOOLS,
        "app/components/server/ContentBoundary.tsx": 1,
      }),
    );
  });

  it("only leaves the checked tools to be loaded by script", () => {
    expect(found(scriptLoadedParts)).toEqual(LOADED_BY_SCRIPT);
    expect(found((text) => (/\blazy\b[^;]*from "react"|React\.lazy/.test(text) ? 1 : 0))).toEqual({});
  });
});

describe("components that read the address's search", () => {
  const readers = siteFiles.filter((file) => source(file).includes("useSearchParams()"));

  it("finds them", () => {
    expect(readers).toContain("app/components/blueprints/BlueprintGallery.tsx");
  });

  it.each(readers)("%s cannot turn a cached page into one rendered per request", (file) => {
    const [holder, mark] = SEARCH_READERS_HELD_BY[file as keyof typeof SEARCH_READERS_HELD_BY] ?? [file, "<Suspense"];
    expect(source(holder)).toContain(mark);
  });
});
