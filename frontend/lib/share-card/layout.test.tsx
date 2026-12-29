import { describe, expect, it } from "vitest";
import eng from "@/messages/eng.json";
import { isDrawn } from "@/app/components/icons/drawn";
import { ROUTE_SEGMENTS } from "@/lib/entity-links";
import { TOOL_LINKS } from "@/lib/tool-links";
import { drawnDataUrl, serializeSvg } from "./drawn-svg";
import { chipsThatFit, fitCard, titleSize } from "./fit";
import type { CardModel } from "./model";
import { directorySegment, pageCard, systemCard } from "./pages";
import { readCardPath, shareCardPath, shareCardUrl } from "./url";

function message(key: string): unknown {
  return key.split(".").reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], eng);
}

describe("share card urls", () => {
  it("puts the locale and page path under /og with a version", () => {
    expect(shareCardPath("eng", "/neighbors/isaki")).toBe("/og/eng/neighbors/isaki.jpg");
    expect(shareCardPath("jpn", "/")).toBe("/og/jpn.jpg");
    expect(shareCardUrl("eng", "/tools/gifts")).toBe("https://miracleparade.com/og/eng/tools/gifts.jpg?v=3");
  });

  it("encodes slugs and reads them back", () => {
    const path = shareCardPath("fra", "/wiki/tips/café");
    expect(path).toBe("/og/fra/wiki/tips/caf%C3%A9.jpg");
    expect(readCardPath(path.slice(4).split("/"))).toEqual({
      locale: "fra",
      href: "/wiki/tips/café",
      format: "jpeg",
    });
  });

  it("reads both picture forms of home and refuses other files or locales", () => {
    expect(readCardPath(["eng.png"])).toEqual({ locale: "eng", href: "/", format: "png" });
    expect(readCardPath(["eng.jpg"])).toEqual({ locale: "eng", href: "/", format: "jpeg" });
    expect(readCardPath(["eng", "neighbors"])).toBeNull();
    expect(readCardPath(["eng", "neighbors.webp"])).toBeNull();
    expect(readCardPath(["xyz", "neighbors.png"])).toBeNull();
    expect(readCardPath([])).toBeNull();
  });
});

describe("page cards", () => {
  it("has a title, pitch and drawn icon for every tool", () => {
    for (const tool of TOOL_LINKS) {
      const card = pageCard(tool.href);
      expect(card, tool.href).not.toBeNull();
      expect(typeof message(card!.title), card!.title).toBe("string");
      expect(typeof message(card!.summary), card!.summary).toBe("string");
      expect(card!.art === "mobai" || isDrawn(card!.art)).toBe(true);
    }
  });

  it("uses message keys that exist for site pages and systems", () => {
    for (const href of ["/tools", "/guides", "/news", "/changelog", "/about", "/developers", "/images", "/wiki", "/minicorner/outfits", "/recipes/by-chef-level", "/gallery/trivia", "/memos", "/beat-boogie"]) {
      const card = pageCard(href)!;
      expect(typeof message(card.title), card.title).toBe("string");
      expect(typeof message(card.summary), card.summary).toBe("string");
    }
    expect(systemCard("cooking").title).toBe("systems.items.cooking.name");
  });

  it("knows every directory and its intro", () => {
    for (const segment of ROUTE_SEGMENTS) {
      expect(directorySegment(`/${segment}`)).toBe(segment);
      expect(typeof message(`browse.directories.${segment}.intro`), segment).toBe("string");
    }
    expect(directorySegment("/tools")).toBeNull();
  });
});

describe("card fitting", () => {
  const base: CardModel = { tone: "neighbors", eyebrow: "Neighbor", title: "Isaki", art: { kind: "logo" }, facts: [] };

  it("sizes titles down as they grow", () => {
    expect(titleSize("Isaki")).toBeGreaterThan(titleSize("Golden Daikabutomaru Statue"));
    expect(titleSize("야채 가득 매시드 포테이토")).toBeLessThan(titleSize("Mount Veggie"));
  });

  it("keeps picture chips to one row", () => {
    expect(chipsThatFit(["Kabuto Beetle", "Rustic Dog House", "Golden Daikabutomaru Statue"])).toBe(2);
    expect(chipsThatFit(["A very very very very very very very long name indeed"])).toBe(1);
  });

  it("drops facts that would not fit under a long title", () => {
    const chip = { src: "x", label: "Potato" };
    const crowded: CardModel = {
      ...base,
      title: "A dish name that will need two whole lines",
      facts: [
        { label: "Ingredients", value: "Potato", pictures: [chip] },
        { label: "Cooked in", value: "Pot" },
        { label: "Sell price", value: "60 Dough" },
      ],
    };
    const fitted = fitCard(crowded);
    expect(fitted.model.facts.length).toBeLessThan(3);
    expect(fitted.model.facts[0].label).toBe("Ingredients");
  });

  it("keeps a summary on a text card", () => {
    const fitted = fitCard({ ...base, summary: "What each neighbor loves, likes and dislikes." });
    expect(fitted.model.summary).toBeDefined();
    expect(fitted.summaryLines).toBeGreaterThan(0);
  });
});

describe("drawn icons on cards", () => {
  it("writes class names as svg attributes", () => {
    expect(serializeSvg(<rect className="o" x="1" strokeWidth={2} />)).toBe('<rect class="o" x="1" stroke-width="2"></rect>');
  });

  it("embeds a stylesheet for the drawn classes", () => {
    const svg = Buffer.from(drawnDataUrl("gift").split(",")[1], "base64").toString();
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain("<style>");
    expect(svg).toContain('class="');
  });
});
