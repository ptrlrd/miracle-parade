import type { ReactElement, ReactNode } from "react";
import { createTranslator, NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { Voices } from "@/i18n/voices";
import messages from "@/messages/eng.json";
import type { Islet, IsletMap, IsletSpot, Neighbor } from "@/types/game-data";

vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) => <a href={href}>{children}</a>,
  useRouter: () => ({}),
  usePathname: () => "/",
}));
vi.mock("@/app/components/shell/PageMessages", () => ({ PageMessages: () => null }));
vi.mock("./use-help-open", () => ({ useHelpOpen: () => false }));
vi.mock("./MarkSpotsEntry", () => ({ MarkSpotsEntry: () => null }));

import { isletMapSection } from "./islet-map-section";

const say = (() => ({ t: createTranslator({ locale: "eng", messages }), locale: "eng" })) as unknown as Voices["say"];
const map = {
  art: { light: "a.webp", dark: "b.webp" },
  size: { w: 100, h: 100 },
  world: { minX: 0, maxX: 10, minZ: 0, maxZ: 10 },
  pixelsPerUnit: 10,
  surfaces: ["ground"],
  floors: [],
  levels: 2,
  features: [],
  landmarks: [],
} as unknown as IsletMap;
const MET: IsletSpot = { id: "neighbor-1", type: "neighbor", x: 5, z: 5, sure: true };

const ENCOUNTERS = {
  "duskshore-islet": { id: "neighbor.1011", kind: "neighbor", slug: "dorjelang", name: { eng: "Dorjelang" } },
  "treelodge-islet": { id: "neighbor.1013", kind: "neighbor", slug: "msafiri", name: { eng: "Msafiri" } },
};

function page(slug: keyof typeof ENCOUNTERS, spots: IsletSpot[]): string {
  const { kind, id } = ENCOUNTERS[slug];
  const section = isletMapSection({
    entity: { id: `islet.${slug}`, slug, type: "encounter", neighbor: { kind, id }, map, spots } as unknown as Islet,
    name: () => slug,
    neighbor: ENCOUNTERS[slug] as unknown as Neighbor,
    crops: [],
    steps: null,
    say,
    locale: "eng",
  });
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="eng" messages={messages}>
      {section?.body as ReactElement}
    </NextIntlClientProvider>,
  );
}

describe("where you meet the Neighbor of an Encounter Islet", () => {
  it.each([
    ["duskshore-islet", "dorjelang", "Dorjelang"],
    ["treelodge-islet", "msafiri", "Msafiri"],
  ] as const)("has a pin and a line on %s once the data holds the spot", (slug, neighbor, name) => {
    const html = page(slug, [MET]);
    expect(html.match(/data-spot="neighbor-1"/g)).toHaveLength(1);
    expect(html).toContain(`aria-label="Where you meet ${name}"`);
    expect(html.replace(/<[^>]*>/g, "")).toContain(`Where you meet ${name}`);
    expect(html).toContain(`href="/neighbors/${neighbor}"`);
  });

  it("has neither while the data holds the spot back", () => {
    const html = page("duskshore-islet", []);
    expect(html).not.toContain("data-spot=");
    expect(html).not.toContain("Where you meet");
  });
});
