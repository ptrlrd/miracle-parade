import { describe, expect, it } from "vitest";
import { meetingsOf } from "@/lib/meetings";
import type { Neighbor } from "@/types/game-data";

const neighbor = (slug: string) => ({ slug, name: { eng: slug } }) as unknown as Neighbor;
const row = (page: string, text: string, label = "Where you meet them") => ({ label: { eng: label }, value: { eng: text }, href: `https://miracleparade.com/neighbors/${page}` });
const extra = [row("harpeno#data-quests", "Bond Lv. 8."), row("frostia#data-quests", "Bond Lv. 2."), row("heyu", "Bond Lv. 6."), row("heyu", "Other", "Neighbor stories")];

describe("where you meet a story character", () => {
  it("links each story to its Neighbor and leaves out one that is not public", () => {
    const found = meetingsOf({ extra }, ["harpeno", "heyu"].map(neighbor));
    expect(found.map((each) => [each.neighbor.slug, each.anchor, each.text.eng])).toEqual([
      ["harpeno", "#data-quests", "Bond Lv. 8."],
      ["heyu", "", "Bond Lv. 6."],
    ]);
  });

  it("has nothing for a character without the rows, or for a row without a link", () => {
    expect(meetingsOf({}, [neighbor("heyu")])).toEqual([]);
    expect(meetingsOf({ extra: [{ label: { eng: "Where you meet them" }, value: { eng: "Somewhere." } }] }, [neighbor("heyu")])).toEqual([]);
  });
});
