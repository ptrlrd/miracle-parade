import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import eng from "@/messages/eng.json";

const pictures = vi.hoisted(() => ({ load: true }));
vi.mock("@/app/components/islet-map/use-icon", () => ({
  useIcon: (src?: string) => (pictures.load && src ? { src } : null),
}));
vi.mock("@/i18n/navigation", () => ({ Link: () => null }));

import { Markdown } from "./Markdown";

const PICTURE = "https://cdn.miracleparade.com/icons/guides/islets/garlic-garden-piece-order.webp";
const help = () =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="eng" messages={eng} timeZone="UTC">
      <Markdown>{`1. **Pink:** one square left.\n\n![The order](${PICTURE})`}</Markdown>
    </NextIntlClientProvider>,
  );

describe("a picture inside written help", () => {
  beforeEach(() => {
    pictures.load = true;
  });

  it("can be opened larger", () => {
    const html = help();
    expect(html).toContain(`src="${PICTURE}"`);
    expect(html).toContain('aria-haspopup="dialog"');
  });

  it("leaves no empty button behind when it does not load, and keeps the steps", () => {
    pictures.load = false;
    const html = help();
    expect(html).not.toMatch(/<button|<img/);
    expect(html).toContain("one square left.");
  });
});
