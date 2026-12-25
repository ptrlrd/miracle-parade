import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { FinderIngredient } from "@/lib/recipe-finder";
import eng from "@/messages/eng.json";

const store = vi.hoisted(() => ({ held: {} as Record<string, number> }));

vi.mock("@/i18n/navigation", () => ({ Link: () => null }));

vi.mock("@/app/components/tools/recipe-finder-store", () => ({
  changeFinder: () => {},
  useFinder: () => ({ mode: "cooking", held: store.held, chef: null, sort: "match" }),
}));

import { RecipePicker } from "./RecipePicker";

const TOMATO_ICON = "https://pictures.test/tomato.webp";
const MANGO: FinderIngredient = { key: "name:mango", name: "Mango", modes: ["cooking"] };
const RARE_TOMATO: FinderIngredient = {
  key: "name:tomato (rare)",
  name: "Tomato (Rare)",
  modes: ["cooking"],
  grade: 2,
  icon: TOMATO_ICON,
  art: { id: "crop.1", kind: "crop", icon: TOMATO_ICON },
};

function heldRow(item: FinderIngredient): string {
  store.held = { [item.key]: 1 };
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="eng" messages={eng} timeZone="UTC">
      <RecipePicker ingredients={[item]} />
    </NextIntlClientProvider>,
  );
}

describe("the pictures beside what the player has", () => {
  it("draws a named basket for an ingredient without a picture", () => {
    const html = heldRow(MANGO);
    expect(html).toMatch(/<svg[^>]*role="img"[^>]*aria-label="Mango"[^>]*><circle/);
    expect(html).not.toContain("<img");
  });

  it("shows a graded ingredient as the plain item with its grade beside it", () => {
    const html = heldRow(RARE_TOMATO);
    expect(html).toMatch(new RegExp(`<img[^>]*src="${TOMATO_ICON}"[^>]*alt="Tomato \\(Rare\\)"`));
    expect(html).toContain(">Rare</span>");
  });
});
