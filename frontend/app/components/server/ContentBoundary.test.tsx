import { globSync, readFileSync } from "node:fs";
import { Suspense, use, type ComponentType, type ReactNode } from "react";
import { prerenderToNodeStream } from "react-dom/static";
import { describe, expect, it } from "vitest";
import { ContentBoundary } from "./ContentBoundary";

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

const FALLBACK_SHOWS_THE_CONTENT = [
  "app/[locale]/dailies/page.tsx",
  "app/components/account/AccountButton.tsx",
  "app/components/blueprints/BlueprintForm.tsx",
  "app/components/blueprints/BlueprintGallery.tsx",
  "app/components/blueprints/OutfitForm.tsx",
  "app/components/neighbors/NeighborPlannerPanel.tsx",
  "app/components/shell/BottomNav.tsx",
  "app/components/shell/HeaderNav.tsx",
  "app/components/shell/LocaleSwitcher.tsx",
  "app/components/shell/MoreMenu.tsx",
  "app/components/tools/NeighborPlanner.tsx",
];

const EXTRA_BESIDE_THE_CONTENT = [
  "app/[locale]/gallery/page.tsx",
  "app/[locale]/layout.tsx",
  "app/[locale]/not-found/similar/page.tsx",
  "app/[locale]/tools/outfit-studio/page.tsx",
  "app/components/shell/AppShell.tsx",
  "app/components/shell/Header.tsx",
];

const NEEDS_SCRIPT_OR_REQUEST = [
  "app/[locale]/contribute/edit/page.tsx",
  "app/[locale]/contribute/guide/page.tsx",
  "app/[locale]/contribute/history/page.tsx",
  "app/[locale]/contribute/mine/page.tsx",
  "app/[locale]/contribute/new/page.tsx",
  "app/[locale]/contribute/page.tsx",
  "app/[locale]/contribute/review/page.tsx",
  "app/[locale]/search/page.tsx",
  "app/components/blueprints/ChecklistPage.tsx",
  "app/components/studio/Studio.tsx",
];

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
    expect(files("app/**/loading.tsx")).toEqual([]);
  });

  it("only meets a plain Suspense in files checked to leave the content visible", () => {
    const found = files("app/**/*.tsx").filter(
      (file) => !/\.test\.tsx$|\/ContentBoundary\.tsx$/.test(file) && source(file).includes("<Suspense"),
    );
    expect(found.sort()).toEqual(
      [...FALLBACK_SHOWS_THE_CONTENT, ...EXTRA_BESIDE_THE_CONTENT, ...NEEDS_SCRIPT_OR_REQUEST].sort(),
    );
  });
});

describe("components that read the address's search", () => {
  const readers = files("app/**/*.tsx").filter(
    (file) => !/\.test\.tsx$/.test(file) && source(file).includes("useSearchParams()"),
  );

  it("finds them", () => {
    expect(readers).toContain("app/components/blueprints/BlueprintGallery.tsx");
  });

  it.each(readers)("%s cannot turn a cached page into one rendered per request", (file) => {
    const [holder, mark] = SEARCH_READERS_HELD_BY[file as keyof typeof SEARCH_READERS_HELD_BY] ?? [file, "<Suspense"];
    expect(source(holder)).toContain(mark);
  });
});
